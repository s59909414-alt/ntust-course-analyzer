from pathlib import Path

from sqlalchemy import func, select

from backend.app.db.models import GradeRecord
from backend.app.services.course_matcher import match_grade_records
from backend.app.services.grade_analyzer import analyze_grades
from backend.app.services.grade_importer import import_grade_file


def test_csv_import_matching_and_idempotency(db):
    path = Path(__file__).parent / "fixtures" / "grades.csv"
    result = import_grade_file(db, path)
    assert result["inserted"] == 3 and not result["errors"]
    records = list(db.scalars(select(GradeRecord)))
    match = match_grade_records("NTUST", "微積分(一)", "王小明", records)
    assert match.confidence == 1.0 and len(match.records) == 2
    assert analyze_grades(match.records).weighted_avg_gpa > 3.9
    import_grade_file(db, path)
    assert db.scalar(select(func.count(GradeRecord.id))) == 3
