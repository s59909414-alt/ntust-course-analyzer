from __future__ import annotations

import json
import math
import re
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from backend.app.db.models import CourseOffering, GradeRecord, Semester
from backend.app.utils.normalization import normalize_course_code, normalize_course_name


class CollectorImportError(ValueError):
    pass


class CollectorCredentialError(CollectorImportError):
    pass


SENSITIVE_KEY_PARTS = (
    "authorization", "cookie", "token", "secret", "session", "xsrf", "csrf",
    "clearance", "fingerprint", "proof", "nonce", "refresh_token",
)
COURSE_CODE_RE = re.compile(r"^[A-Za-z0-9_-]+$")
SEMESTER_RE = re.compile(r"^\d{3}[12]$")
BEARER_RE = re.compile(r"\bbearer\s+[A-Za-z0-9._~+\-/]+=*", re.IGNORECASE)
SENSITIVE_VALUE_RE = re.compile(
    r"^(authorization|cookie|set-cookie|refresh_token|myntust_session|cf_clearance)$|"
    r"\b(authorization|cookie|set-cookie|refresh_token|myntust_session|cf_clearance)\s*[:=]",
    re.IGNORECASE,
)


def _sensitive_key(key: object) -> bool:
    normalized = str(key).lower().replace("-", "_").replace(" ", "_")
    return any(part in normalized for part in SENSITIVE_KEY_PARTS)


def _find_sensitive(value: Any, path: str = "$") -> str | None:
    if isinstance(value, dict):
        for key, nested in value.items():
            if _sensitive_key(key):
                return f"{path}.{key}"
            found = _find_sensitive(nested, f"{path}.{key}")
            if found:
                return found
    elif isinstance(value, list):
        for index, nested in enumerate(value):
            found = _find_sensitive(nested, f"{path}[{index}]")
            if found:
                return found
    elif isinstance(value, str):
        stripped = value.strip()
        if BEARER_RE.search(stripped) or SENSITIVE_VALUE_RE.search(stripped):
            return path
    return None


def load_collector_export(content: bytes) -> dict[str, Any]:
    try:
        payload = json.loads(content.decode("utf-8-sig"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise CollectorImportError("Collector JSON 格式無效") from exc
    if not isinstance(payload, dict):
        raise CollectorImportError("Collector export 必須是 JSON object")
    sensitive_path = _find_sensitive(payload)
    if sensitive_path:
        raise CollectorCredentialError(
            "檔案似乎包含登入資訊，請勿上傳原始 HAR、Network export 或 Copy as cURL；"
            f"偵測位置：{sensitive_path}"
        )
    if type(payload.get("schema_version")) is not int or payload["schema_version"] != 1:
        raise CollectorImportError("不支援的 Collector schema_version")
    if payload.get("source") != "myntust-browser":
        raise CollectorImportError("Collector source 必須是 myntust-browser")
    if not isinstance(payload.get("records"), list):
        raise CollectorImportError("Collector records 必須是 array")
    return payload


def _optional_number(value: Any, *, maximum: float | None = None) -> float | None:
    if value in (None, ""):
        return None
    try:
        result = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(result) or result < 0 or (maximum is not None and result > maximum):
        return None
    return result


def _optional_count(value: Any) -> int | None:
    result = _optional_number(value)
    if result is None or not result.is_integer():
        return None
    return int(result)


def _parse_grades(value: Any) -> dict[str, int]:
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except json.JSONDecodeError:
            return {}
    if not isinstance(value, dict):
        return {}
    grades: dict[str, int] = {}
    for key, raw in value.items():
        count = _optional_count(raw)
        if str(key).strip() and count is not None:
            grades[str(key).strip().upper()] = count
    return grades


def _parse_record(value: Any) -> tuple[dict[str, Any] | None, str | None]:
    if not isinstance(value, dict):
        return None, "record 不是 object"
    course_no = value.get("course_no")
    if not isinstance(course_no, str) or not COURSE_CODE_RE.fullmatch(course_no.strip()):
        return None, "course_no 無效"
    semester_text = str(value.get("semester", ""))
    if not SEMESTER_RE.fullmatch(semester_text) or not 100 <= int(semester_text[:3]) <= 199:
        return None, "semester 無效"
    raw_gpa = value.get("gpa")
    gpa = _optional_number(raw_gpa, maximum=4.3)
    if raw_gpa not in (None, "") and gpa is None:
        return None, "gpa 無效"
    raw_total = value.get("total")
    total = _optional_count(raw_total)
    if raw_total not in (None, "") and total is None:
        return None, "total 無效"
    course_name = value.get("course_name")
    if course_name is not None and not isinstance(course_name, str):
        return None, "course_name 無效"
    grades = _parse_grades(value.get("grades"))
    return {
        "course_no": normalize_course_code(course_no),
        "semester": semester_text,
        "course_name": course_name.strip() if isinstance(course_name, str) and course_name.strip() else None,
        "gpa": gpa,
        "total": total,
        "grades": grades,
        "captured_at": value.get("captured_at") if isinstance(value.get("captured_at"), str) else None,
        "capture_method": value.get("capture_method") if value.get("capture_method") in {"network", "dom"} else "network",
    }, None


def _offering_for_code(db: Session, course_code: str) -> CourseOffering | None:
    return db.scalar(
        select(CourseOffering)
        .join(CourseOffering.semester)
        .options(selectinload(CourseOffering.identity), selectinload(CourseOffering.instructors))
        .where(CourseOffering.source_school == "NTUST", CourseOffering.course_code == course_code)
        .order_by(Semester.code.desc())
    )


def import_collector_export(db: Session, payload: dict[str, Any]) -> dict[str, Any]:
    received = len(payload["records"])
    inserted = updated = skipped = invalid = 0
    matched_codes: set[str] = set()
    unmatched_codes: set[str] = set()
    errors: list[str] = []

    for index, raw_record in enumerate(payload["records"]):
        record, error = _parse_record(raw_record)
        if record is None:
            invalid += 1
            errors.append(f"record {index + 1}: {error}")
            continue
        if record["gpa"] is None:
            skipped += 1
            errors.append(f"record {index + 1}: GPA 為空，已跳過")
            continue

        course_code = record["course_no"]
        offering = _offering_for_code(db, course_code)
        if offering:
            matched_codes.add(course_code)
            course_name = offering.course_name
            normalized_name = offering.normalized_course_name
            instructors = offering.teacher_string
            teacher_key = offering.identity.teacher_key
        else:
            unmatched_codes.add(course_code)
            course_name = record["course_name"] or course_code
            normalized_name = normalize_course_name(course_name)
            instructors = None
            teacher_key = ""

        grades = record["grades"]
        existing = db.scalar(select(GradeRecord).where(
            GradeRecord.source == "myntust",
            GradeRecord.course_code == course_code,
            GradeRecord.semester == record["semester"],
        ))
        values = {
            "semester": record["semester"],
            "course_code": course_code,
            "source_school": "NTUST",
            "course_name": course_name,
            "normalized_course_name": normalized_name,
            "instructors": instructors,
            "teacher_key": teacher_key,
            "gpa": record["gpa"],
            "student_count": record["total"],
            "a_plus": grades.get("A+"), "a": grades.get("A"), "a_minus": grades.get("A-"),
            "b_plus": grades.get("B+"), "b": grades.get("B"), "b_minus": grades.get("B-"),
            "c_plus": grades.get("C+"), "c": grades.get("C"), "c_minus": grades.get("C-"),
            "d": grades.get("D"), "e": grades.get("E"), "fail": grades.get("F"),
            "x": grades.get("X"), "withdraw": grades.get("W"),
            "source": "myntust",
            "source_reference": f"myntust-browser:{course_code}:{record['semester']}",
            "raw_data": {
                "source": "myntust-browser",
                "import_method": "browser_collector",
                "capture_method": record["capture_method"],
                "course_no": course_code,
                "semester": int(record["semester"]),
                "course_name": record["course_name"],
                "GPA": record["gpa"],
                "total": record["total"],
                "grades": grades,
                "captured_at": record["captured_at"],
            },
            "fetched_at": datetime.now(timezone.utc),
        }
        if existing:
            for key, value in values.items():
                setattr(existing, key, value)
            updated += 1
        else:
            db.add(GradeRecord(**values))
            db.flush()
            inserted += 1

    db.commit()
    return {
        "records_received": received,
        "records_valid": inserted + updated + skipped,
        "inserted": inserted,
        "updated": updated,
        "skipped": skipped,
        "invalid": invalid,
        "courses_matched": len(matched_codes),
        "courses_unmatched": len(unmatched_codes),
        "errors": errors[:100],
    }
