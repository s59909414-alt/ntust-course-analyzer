from __future__ import annotations

import json
from collections import Counter
from datetime import datetime
from pathlib import Path
from typing import Any

from openpyxl import load_workbook
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from backend.app.core.config import ROOT_DIR
from backend.app.db.models import (
    CourseIdentity,
    CourseOffering,
    ImportBatch,
    Instructor,
    Semester,
    offering_instructor,
)
from backend.app.services.source_school import detect_source_school
from backend.app.utils.normalization import (
    canonical_teacher_key,
    normalize_course_code,
    normalize_course_name,
    normalize_instructor_name,
    split_instructors,
)
from backend.app.utils.semester import display_semester, parse_semester


HEADER_ALIASES = {
    "課程代碼": ("課程代碼", "課號", "課程編號"),
    "課程名稱": ("課程名稱", "課名"),
    "授課教師": ("授課教師", "教師", "老師"),
    "向度": ("向度",),
    "學分數": ("學分數", "學分"),
    "選修必修": ("選修必修", "必選修", "修別"),
    "本校選課人數": ("本校選課人數",),
    "選課總人數": ("選課總人數", "修課人數"),
    "本校加退選人數上限/新生第一學期初選人數上限": ("本校加退選人數上限/新生第一學期初選人數上限",),
    "本校初選人數上限(限舊生)": ("本校初選人數上限(限舊生)",),
    "教室": ("教室",),
    "節次": ("節次", "上課時間"),
    "備註": ("備註",),
}


def _clean_header(value: Any) -> str:
    return str(value or "").strip().replace("\n", "")


def _find_header(ws) -> tuple[int, list[str]]:
    for row_number, row in enumerate(ws.iter_rows(values_only=True), 1):
        headers = [_clean_header(value) for value in row]
        if "課程名稱" in headers and ("課程代碼" in headers or "課號" in headers):
            return row_number, headers
    raise ValueError("找不到必要欄位「課程代碼」與「課程名稱」")


def _canonical_row(raw: dict[str, Any]) -> dict[str, Any]:
    result = dict(raw)
    for canonical, aliases in HEADER_ALIASES.items():
        for alias in aliases:
            if alias in raw:
                result[canonical] = raw[alias]
                break
    return result


def read_excel(path: str | Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    input_path = Path(path)
    if input_path.suffix.lower() not in {".xlsx", ".xlsm"}:
        raise ValueError("Excel 格式不支援，請使用 .xlsx")
    workbook = load_workbook(input_path, read_only=True, data_only=True)
    ws = workbook.active
    header_row, headers = _find_header(ws)
    rows: list[dict[str, Any]] = []
    invalid: list[dict[str, Any]] = []
    rows_read = 0
    for excel_row, values in enumerate(ws.iter_rows(min_row=header_row + 1, values_only=True), header_row + 1):
        if not any(value not in (None, "") for value in values):
            continue
        rows_read += 1
        raw = {headers[index] or f"unknown_{index + 1}": value for index, value in enumerate(values) if index < len(headers)}
        row = _canonical_row(raw)
        code = normalize_course_code(row.get("課程代碼"))
        name = str(row.get("課程名稱") or "").strip()
        if not code or not name:
            invalid.append({"row": excel_row, "error": "缺少課程代碼或課程名稱"})
            continue
        row["_excel_row"] = excel_row
        rows.append(row)
    workbook.close()
    return rows, {"rows_read": rows_read, "invalid_rows": invalid, "headers": headers, "sheet": ws.title}


def _number(value: Any, cast=float):
    if value in (None, ""):
        return None
    try:
        return cast(float(value))
    except (TypeError, ValueError):
        return None


def import_semester(
    db: Session,
    path: str | Path,
    semester: str,
    replace: bool = False,
    report_dir: str | Path | None = None,
    source_filename: str | None = None,
) -> dict[str, Any]:
    canonical = parse_semester(semester)
    rows, metadata = read_excel(path)
    source_name = Path(source_filename).name if source_filename else Path(path).name
    existing = db.scalar(select(Semester).where(Semester.code == canonical))
    if existing and not replace:
        raise ValueError(f"學期 {display_semester(canonical)} 已存在；若要重匯請加上 --replace")
    if existing:
        offering_ids = select(CourseOffering.id).where(CourseOffering.semester_id == existing.id)
        db.execute(delete(offering_instructor).where(offering_instructor.c.offering_id.in_(offering_ids)))
        db.execute(delete(CourseOffering).where(CourseOffering.semester_id == existing.id))
        db.flush()
        db.expire_all()
        semester_row = existing
        semester_row.source_file = source_name
        semester_row.imported_at = datetime.now()
    else:
        semester_row = Semester(code=canonical, display_name=display_semester(canonical), source_file=source_name)
        db.add(semester_row)
        db.flush()

    school_counts: Counter[str] = Counter()
    instructor_keys: set[str] = set()
    identity_ids: set[int] = set()
    warnings: list[str] = []
    inserted = 0
    for row in rows:
        detection = detect_source_school(row)
        school = detection.school.value
        school_counts[school] += 1
        warnings.extend(f"row {row['_excel_row']}: {warning}" for warning in detection.warnings)
        course_name = str(row["課程名稱"]).strip()
        normalized_name = normalize_course_name(course_name)
        teacher_names = split_instructors(row.get("授課教師"))
        teacher_key = canonical_teacher_key(teacher_names)
        identity = db.scalar(
            select(CourseIdentity).where(
                CourseIdentity.source_school == school,
                CourseIdentity.normalized_course_name == normalized_name,
                CourseIdentity.teacher_key == teacher_key,
            )
        )
        if not identity:
            identity = CourseIdentity(
                source_school=school,
                course_name=course_name,
                normalized_course_name=normalized_name,
                teacher_key=teacher_key,
            )
            db.add(identity)
            db.flush()
        identity_ids.add(identity.id)
        instructors: list[Instructor] = []
        for display_name in teacher_names:
            normalized = normalize_instructor_name(display_name)
            instructor_keys.add(normalized)
            instructor = db.scalar(select(Instructor).where(Instructor.normalized_name == normalized))
            if not instructor:
                instructor = Instructor(name=display_name, normalized_name=normalized)
                db.add(instructor)
                db.flush()
            instructors.append(instructor)
        offering = CourseOffering(
            semester_id=semester_row.id,
            identity_id=identity.id,
            source_school=school,
            source_school_reason=detection.reason,
            course_code=normalize_course_code(row.get("課程代碼")),
            original_course_code=str(row.get("課程代碼") or "").strip() or None,
            course_name=course_name,
            normalized_course_name=normalized_name,
            teacher_string=str(row.get("授課教師") or "").strip() or None,
            credits=_number(row.get("學分數")),
            required_elective=str(row.get("選修必修") or "").strip() or None,
            dimension=str(row.get("向度") or "").strip() or None,
            classroom=str(row.get("教室") or "").strip() or None,
            schedule=str(row.get("節次") or "").strip() or None,
            notes=str(row.get("備註") or "").strip() or None,
            student_count=_number(row.get("選課總人數") or row.get("本校選課人數"), int),
            capacity=_number(row.get("本校加退選人數上限/新生第一學期初選人數上限") or row.get("本校初選人數上限(限舊生)"), int),
            raw_data={key: value for key, value in row.items() if not key.startswith("_")},
            instructors=instructors,
        )
        db.add(offering)
        inserted += 1

    report = {
        "semester": display_semester(canonical),
        "canonical_semester": canonical,
        "source_file": source_name,
        "rows_read": metadata["rows_read"],
        "valid_offerings": len(rows),
        "invalid_rows": len(metadata["invalid_rows"]),
        "invalid_details": metadata["invalid_rows"],
        "schools": {
            "NTUST": school_counts["NTUST"], "NTU": school_counts["NTU"], "NTNU": school_counts["NTNU"],
            "OTHER": school_counts["OTHER"], "UNKNOWN": school_counts["UNKNOWN"],
        },
        "unique_instructors": len(instructor_keys),
        "unique_course_identities": len(identity_ids),
        "inserted": inserted,
        "updated": 0,
        "skipped": 0,
        "errors": 0,
        "warnings": warnings,
        "headers": metadata["headers"],
    }
    db.add(ImportBatch(
        semester_code=canonical,
        source_file=source_name,
        row_count=metadata["rows_read"],
        status="completed" if not metadata["invalid_rows"] else "completed_with_errors",
        errors=metadata["invalid_rows"],
        report=report,
    ))
    db.commit()
    output_dir = Path(report_dir) if report_dir else ROOT_DIR / "data" / "import_reports"
    output_dir.mkdir(parents=True, exist_ok=True)
    report_path = output_dir / f"{canonical}_{datetime.now():%Y%m%d_%H%M%S}.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2, default=str), encoding="utf-8")
    report["report_path"] = str(report_path)
    return report
