from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.db.models import Article, CourseOffering
from backend.app.utils.normalization import normalize_course_name, normalize_instructor_name


FORUMS = {
    "NTUST": {"name": "台科大板", "slug": "ntust"},
    "NTNU": {"name": "師範大學板", "slug": "ntnu"},
    "NTU": {"name": "臺灣大學板", "slug": "ntu"},
}
TERM_SEPARATOR_RE = re.compile(r"[()（）\[\]【】&＆/+、,，:：;；\s]+")


def get_dcard_forum(source_school: str) -> dict[str, str] | None:
    return FORUMS.get(str(source_school).upper())


def build_dcard_search_url(course_name: str, source_school: str) -> str:
    """Build one official Dcard search URL using only the course name."""
    params = {"tab": "latest", "query": str(course_name).strip()}
    forum = get_dcard_forum(source_school)
    if forum:
        params["forum"] = forum["slug"]
    return f"https://www.dcard.tw/search?{urlencode(params)}"


def build_dcard_queries(course_name: str) -> list[str]:
    """Return the sole provider query: the course name."""
    query = str(course_name).strip()
    return [query] if query else []


def _course_terms(course_name: str) -> tuple[str, list[str]]:
    full = normalize_course_name(course_name)
    fragments = {
        normalize_course_name(term)
        for term in TERM_SEPARATOR_RE.split(course_name)
        if len(normalize_course_name(term)) >= 2
    }
    fragments.discard(full)
    return full, sorted(fragments, key=len, reverse=True)


def article_relevance_score(
    *,
    course_name: str,
    title: str,
    snippet: str | None,
    instructors: list[str] | None = None,
) -> float:
    """Rank by course-name evidence; instructor matches are a small optional bonus."""
    full, fragments = _course_terms(course_name)
    normalized_title = normalize_course_name(title)
    normalized_snippet = normalize_course_name(snippet)

    if full and full in normalized_title:
        score = 100.0
    elif any(term in normalized_title for term in fragments):
        score = 75.0
    elif full and full in normalized_snippet:
        score = 60.0
    elif any(term in normalized_snippet for term in fragments):
        score = 40.0
    else:
        return 0.0

    combined = normalize_instructor_name(f"{title} {snippet or ''}")
    if any(normalize_instructor_name(name) in combined for name in instructors or [] if name.strip()):
        score += 5.0
    return score


def fallback_article_response(course_name: str, source_school: str) -> dict:
    forum = get_dcard_forum(source_school)
    return {
        "provider": "fallback",
        "forum_name": forum["name"] if forum else "全站",
        "forum_slug": forum["slug"] if forum else None,
        "queries": build_dcard_queries(course_name),
        "search_urls": [build_dcard_search_url(course_name, source_school)],
        "items": [],
    }


def article_response(db: Session, offering: CourseOffering) -> dict:
    cutoff = datetime.now(timezone.utc) - timedelta(seconds=settings.article_cache_ttl)
    cached = list(db.scalars(select(Article).where(
        Article.source_school == offering.source_school,
        Article.normalized_course_name == offering.normalized_course_name,
        Article.fetched_at >= cutoff,
    ).limit(50)))
    instructors = [row.name for row in offering.instructors]
    forum = get_dcard_forum(offering.source_school)
    ranked = [
        (
            article_relevance_score(
                course_name=offering.course_name,
                title=row.title,
                snippet=row.snippet,
                instructors=instructors,
            ),
            row,
        )
        for row in cached
    ]
    ranked = sorted((item for item in ranked if item[0] > 0), key=lambda item: item[0], reverse=True)[:10]
    return {
        "provider": cached[0].source if cached else "fallback",
        "forum_name": forum["name"] if forum else "全站",
        "forum_slug": forum["slug"] if forum else None,
        "queries": build_dcard_queries(offering.course_name),
        "search_urls": [build_dcard_search_url(offering.course_name, offering.source_school)],
        "items": [
            {
                "title": row.title,
                "url": row.url,
                "snippet": row.snippet,
                "published_at": row.published_at,
                "source": row.source,
                "relevance_score": score,
            }
            for score, row in ranked
        ],
    }
