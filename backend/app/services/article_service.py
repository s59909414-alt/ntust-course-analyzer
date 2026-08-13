from urllib.parse import quote_plus
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.db.models import Article, CourseOffering


FORUMS = {
    "NTUST": {"name": "台科大板", "slug": "ntust"},
    "NTNU": {"name": "師範大學板", "slug": "ntnu"},
    "NTU": {"name": "臺灣大學板", "slug": "ntu"},
}


def get_dcard_forum(source_school: str) -> dict | None:
    return FORUMS.get(str(source_school).upper())


def build_dcard_queries(course_name: str, instructors: list[str], source_school: str) -> list[str]:
    forum = get_dcard_forum(source_school)
    scope = f"site:dcard.tw/f/{forum['slug']}" if forum else "site:dcard.tw"
    teacher = " ".join(instructors)
    queries = [f'{scope} "{course_name}"' + (f' "{teacher}"' if teacher else "")]
    if teacher:
        queries.append(f'{scope} "{teacher}"')
    queries.append(f'{scope} "{course_name}"')
    return list(dict.fromkeys(queries))


def fallback_article_response(course_name: str, instructors: list[str], source_school: str) -> dict:
    forum = get_dcard_forum(source_school)
    queries = build_dcard_queries(course_name, instructors, source_school)
    return {
        "provider": "fallback",
        "forum_name": forum["name"] if forum else "Dcard",
        "forum_slug": forum["slug"] if forum else None,
        "queries": queries,
        "search_urls": [f"https://www.google.com/search?q={quote_plus(query)}" for query in queries],
        "items": [],
    }


def article_response(db: Session, offering: CourseOffering) -> dict:
    cutoff = datetime.now(timezone.utc) - timedelta(seconds=settings.article_cache_ttl)
    cached = list(db.scalars(select(Article).where(
        Article.source_school == offering.source_school,
        Article.normalized_course_name == offering.normalized_course_name,
        Article.teacher_key == offering.identity.teacher_key,
        Article.fetched_at >= cutoff,
    ).order_by(Article.relevance_score.desc()).limit(10)))
    if not cached:
        return fallback_article_response(
            offering.course_name, [row.name for row in offering.instructors], offering.source_school
        )
    forum = get_dcard_forum(offering.source_school)
    return {
        "provider": cached[0].source,
        "forum_name": forum["name"] if forum else "Dcard",
        "forum_slug": cached[0].forum_slug,
        "queries": list(dict.fromkeys(row.search_query for row in cached)),
        "search_urls": [],
        "items": [
            {"title": row.title, "url": row.url, "snippet": row.snippet, "published_at": row.published_at,
             "source": row.source, "relevance_score": row.relevance_score}
            for row in cached
        ],
    }
