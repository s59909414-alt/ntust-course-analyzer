import pytest

from backend.app.db.models import GradeRecord
from backend.app.services.grade_analyzer import analyze_grades, gpa_to_score


def grade(semester, gpa, students):
    return GradeRecord(
        semester=semester, source_school="NTUST", course_name="測試", normalized_course_name="測試",
        instructors="王小明", teacher_key="王小明", gpa=gpa, student_count=students,
        source="csv", source_reference=semester, raw_data={},
    )


def test_weighted_and_recent_gpa():
    analysis = analyze_grades([grade("1141", 4.0, 100), grade("1131", 3.0, 50)])
    assert analysis.weighted_avg_gpa == pytest.approx(3.67, abs=.01)
    assert analysis.recent_gpa > analysis.weighted_avg_gpa


def test_confidence_stability_recommendation():
    analysis = analyze_grades([grade("1141", 4.0, 100), grade("1131", 3.9, 100), grade("1121", 4.1, 100), grade("1111", 4.0, 100)])
    assert analysis.confidence_score > 75
    assert analysis.stability_score > 80
    assert 0 <= analysis.recommendation_score <= 100


def test_single_semester_stability_is_unknown():
    assert analyze_grades([grade("1141", 4.0, 10)]).stability_score is None
    assert gpa_to_score(4.3) == 100

