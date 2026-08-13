from datetime import datetime, timezone
from urllib.parse import parse_qs, urlparse

from backend.app.db.models import Article, CourseIdentity, CourseOffering, Semester, SourceSchool
from backend.app.services.article_service import (
    article_relevance_score,
    article_response,
    build_dcard_queries,
    build_dcard_search_url,
    get_dcard_forum,
)
from backend.app.services.source_school import detect_source_school


def test_detect_ntnu_from_remark():
    assert detect_source_school({"備註": "師大課程／中文授課"}).school == SourceSchool.NTNU


def test_detect_ntu_from_remark():
    assert detect_source_school({"備註": "台大課程／"}).school == SourceSchool.NTU


def test_detect_ntust_default():
    assert detect_source_school({"課程代碼": "GE1234", "備註": ""}).school == SourceSchool.NTUST


def test_dcard_forums():
    assert get_dcard_forum("NTUST")["slug"] == "ntust"
    assert get_dcard_forum("NTNU")["slug"] == "ntnu"
    assert get_dcard_forum("NTU")["slug"] == "ntu"


def _url_params(course_name: str, school: str) -> tuple[str, dict[str, list[str]]]:
    url = build_dcard_search_url(course_name, school)
    return url, parse_qs(urlparse(url).query)


def test_ntust_uses_official_dcard_search_with_course_name_only():
    url, params = _url_params("性別與法律", "NTUST")
    assert url.startswith("https://www.dcard.tw/search?")
    assert params == {"tab": ["latest"], "query": ["性別與法律"], "forum": ["ntust"]}
    assert "google" not in url.lower() and "site%3A" not in url


def test_ntu_and_ntnu_use_their_forums():
    assert _url_params("邏輯", "NTU")[1]["forum"] == ["ntu"]
    assert _url_params("音樂鑑賞", "NTNU")[1]["forum"] == ["ntnu"]


def test_unknown_and_other_do_not_force_a_forum():
    assert "forum" not in _url_params("跨校課程", "UNKNOWN")[1]
    assert "forum" not in _url_params("跨校課程", "OTHER")[1]


def test_instructors_and_multiple_instructors_never_enter_query():
    assert build_dcard_queries("工程倫理") == ["工程倫理"]
    url = build_dcard_search_url("工程倫理", "NTUST")
    assert "王小明" not in url and "李小華" not in url


def test_special_characters_use_standard_url_encoding():
    url, params = _url_params("微積分(一) & C++ / Lab", "NTUST")
    assert params["query"] == ["微積分(一) & C++ / Lab"]
    assert " " not in url and "& C" not in url


def test_course_name_match_is_kept_without_teacher_and_teacher_is_only_bonus():
    without_teacher = article_relevance_score(
        course_name="情感與法律",
        title="115-1 通識推薦",
        snippet="這學期很推薦情感與法律，討論內容很實用。",
        instructors=["王小明"],
    )
    with_teacher = article_relevance_score(
        course_name="情感與法律",
        title="情感與法律修課心得",
        snippet="王小明老師授課。",
        instructors=["王小明"],
    )
    assert without_teacher > 0
    assert with_teacher > article_relevance_score(
        course_name="情感與法律",
        title="情感與法律修課心得",
        snippet="值得推薦。",
        instructors=["王小明"],
    )
    assert article_relevance_score(
        course_name="情感與法律",
        title="王小明老師心得",
        snippet="沒有提到課程名稱",
        instructors=["王小明"],
    ) == 0


def test_article_cache_is_shared_by_course_name_not_teacher_key(db):
    semester = Semester(code="1151", display_name="115-1", source_file="test.xlsx")
    identity = CourseIdentity(
        source_school="NTUST",
        course_name="性別與法律",
        normalized_course_name="性別與法律",
        teacher_key="新老師",
    )
    db.add_all([semester, identity])
    db.flush()
    offering = CourseOffering(
        semester_id=semester.id,
        identity_id=identity.id,
        source_school="NTUST",
        source_school_reason="test",
        course_code="GE1001",
        original_course_code="GE1001",
        course_name="性別與法律",
        normalized_course_name="性別與法律",
        teacher_string="新老師",
        raw_data={},
    )
    db.add_all([
        offering,
        Article(
            source_school="NTUST",
            normalized_course_name="性別與法律",
            teacher_key="舊老師",
            forum_slug="ntust",
            search_query="舊的查詢",
            title="性別與法律修課心得",
            url="https://www.dcard.tw/f/ntust/p/1",
            snippet="文章沒有新老師姓名也應保留",
            source="Dcard",
            relevance_score=1,
            fetched_at=datetime.now(timezone.utc),
        ),
    ])
    db.commit()

    response = article_response(db, offering)

    assert response["queries"] == ["性別與法律"]
    assert response["items"][0]["title"] == "性別與法律修課心得"
    assert response["search_urls"] == [build_dcard_search_url("性別與法律", "NTUST")]
