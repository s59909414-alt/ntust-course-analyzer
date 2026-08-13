from backend.app.utils.normalization import (
    canonical_teacher_key,
    normalize_course_code,
    normalize_course_name,
    normalize_instructor_name,
)
from backend.app.utils.semester import display_semester, parse_semester


def test_normalize_course_name():
    assert normalize_course_name(" 微積分（一）\u200b ") == normalize_course_name("微積分(一)")


def test_normalize_instructor():
    assert normalize_instructor_name(" 王 小明 ") == "王小明"


def test_teacher_set_canonicalization():
    assert canonical_teacher_key("王小明,李小華") == canonical_teacher_key("李小華、王小明")


def test_course_code_and_semester():
    assert normalize_course_code(" ge-1234 ") == "GE1234"
    assert parse_semester("115-1") == "1151"
    assert display_semester("1151") == "115-1"

