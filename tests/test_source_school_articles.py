from backend.app.db.models import SourceSchool
from backend.app.services.article_service import build_dcard_queries, get_dcard_forum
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


def test_dcard_query_ntnu():
    query = build_dcard_queries("音樂鑑賞", ["林芝良"], "NTNU")[0]
    assert "/f/ntnu" in query and "/f/ntust" not in query


def test_dcard_query_ntu():
    assert "/f/ntu" in build_dcard_queries("邏輯", ["傅皓政"], "NTU")[0]

