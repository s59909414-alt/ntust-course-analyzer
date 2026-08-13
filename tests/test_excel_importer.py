from openpyxl import Workbook
from sqlalchemy import func, select

from backend.app.db.models import CourseIdentity, CourseOffering
from backend.app.services.excel_importer import import_semester, read_excel


def make_excel(path):
    wb = Workbook()
    ws = wb.active
    ws.append(["未知欄位", "課程名稱", "備註", "授課教師", "課程代碼", "學分數", "節次"])
    ws.append(["保留", "微積分（一）", "", "王小明、李小華", "GE-1001", 3, "M1、M2"])
    ws.append(["保留", "音樂鑑賞", "師大課程／中文授課", "林芝良", "3NG1001", 2, "F1、F2"])
    ws.append([None] * 7)
    wb.save(path)


def test_excel_import_and_replace(tmp_path, db):
    path = tmp_path / "courses.xlsx"
    make_excel(path)
    rows, meta = read_excel(path)
    assert len(rows) == 2 and meta["invalid_rows"] == []
    report = import_semester(db, path, "115-1", report_dir=tmp_path / "reports")
    assert report["valid_offerings"] == 2
    assert report["schools"]["NTNU"] == 1
    assert db.scalar(select(func.count(CourseOffering.id))) == 2
    import_semester(db, path, "115-1", replace=True, report_dir=tmp_path / "reports")
    assert db.scalar(select(func.count(CourseOffering.id))) == 2


def test_school_in_course_identity(tmp_path, db):
    path = tmp_path / "courses.xlsx"
    make_excel(path)
    import_semester(db, path, "115-1", report_dir=tmp_path / "reports")
    identities = list(db.scalars(select(CourseIdentity)))
    assert {identity.source_school for identity in identities} == {"NTUST", "NTNU"}
