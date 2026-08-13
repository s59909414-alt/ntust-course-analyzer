from __future__ import annotations

import csv
import json
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.db.models import GradeRecord, SourceSchool
from backend.app.utils.normalization import canonical_teacher_key, normalize_course_name
from backend.app.utils.semester import parse_semester


DISTRIBUTION_FIELDS = ["a_plus", "a", "a_minus", "b_plus", "b", "b_minus", "c_plus", "c", "c_minus", "d", "e", "fail", "x", "withdraw"]


def _optional_int(value):
    if value in (None, ""):
        return None
    return int(float(value))


def _record(row: dict, source: str, reference: str) -> GradeRecord:
    for required in ("semester", "course_name", "gpa"):
        if row.get(required) in (None, ""):
            raise ValueError(f"GPA 資料缺少必要欄位：{required}")
    school = str(row.get("source_school") or SourceSchool.UNKNOWN.value).upper()
    if school not in {item.value for item in SourceSchool}:
        school = SourceSchool.UNKNOWN.value
    instructors = str(row.get("instructors") or row.get("teacher") or "").strip()
    payload = dict(row)
    values = {field: _optional_int(row.get(field)) for field in DISTRIBUTION_FIELDS}
    return GradeRecord(
        semester=parse_semester(row["semester"]), source_school=school,
        course_code=str(row.get("course_code") or "").strip().upper() or None,
        course_name=str(row["course_name"]).strip(), normalized_course_name=normalize_course_name(row["course_name"]),
        instructors=instructors or None, teacher_key=canonical_teacher_key(instructors), gpa=float(row["gpa"]),
        student_count=_optional_int(row.get("student_count")), source=source, source_reference=reference,
        raw_data=payload, **values,
    )


def import_grade_rows(db: Session, rows: list[dict], source: str, reference: str) -> dict:
    inserted = 0
    errors: list[str] = []
    for index, row in enumerate(rows, 1):
        try:
            record = _record(row, source, f"{reference}#{index}")
            existing = db.scalar(select(GradeRecord).where(
                GradeRecord.source == record.source,
                GradeRecord.source_reference == record.source_reference,
                GradeRecord.semester == record.semester,
                GradeRecord.source_school == record.source_school,
                GradeRecord.normalized_course_name == record.normalized_course_name,
                GradeRecord.teacher_key == record.teacher_key,
            ))
            if existing:
                for field in ["course_name", "instructors", "gpa", "student_count", *DISTRIBUTION_FIELDS, "raw_data"]:
                    setattr(existing, field, getattr(record, field))
            else:
                db.add(record)
            inserted += 1
        except (ValueError, TypeError) as exc:
            errors.append(f"row {index}: {exc}")
    db.commit()
    return {"rows": len(rows), "inserted": inserted, "errors": errors}


def import_grade_file(db: Session, path: str | Path) -> dict:
    input_path = Path(path)
    if input_path.suffix.lower() == ".csv":
        with input_path.open("r", encoding="utf-8-sig", newline="") as handle:
            rows = list(csv.DictReader(handle))
        source = "csv"
    elif input_path.suffix.lower() == ".json":
        payload = json.loads(input_path.read_text(encoding="utf-8"))
        rows = payload if isinstance(payload, list) else payload.get("records", [])
        source = "json"
    else:
        raise ValueError("GPA 匯入只支援 CSV 或 JSON")
    return import_grade_rows(db, rows, source, input_path.name)
