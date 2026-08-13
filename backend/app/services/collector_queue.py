from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from backend.app.db.models import CourseOffering, Semester
from backend.app.utils.normalization import normalize_course_code
from backend.app.utils.semester import parse_semester


VALID_COLLECTOR_COURSE_CODE = re.compile(r"^[A-Z0-9_-]+$")


class CollectorQueueNotFoundError(ValueError):
    pass


def generate_collector_queue(db: Session, semester: object) -> dict[str, Any]:
    """Build the single Collector Queue schema shared by HTTP and maintenance CLI."""
    canonical = parse_semester(semester)
    offerings = list(db.scalars(
        select(CourseOffering)
        .join(CourseOffering.semester)
        .options(selectinload(CourseOffering.instructors))
        .where(Semester.code == canonical)
        .order_by(CourseOffering.course_code, CourseOffering.id)
    ))
    if not offerings:
        raise CollectorQueueNotFoundError("找不到指定學期或該學期尚無 Course Offering")

    ntust_offerings = [offering for offering in offerings if offering.source_school == "NTUST"]
    unique: dict[str, CourseOffering] = {}
    for offering in ntust_offerings:
        code = normalize_course_code(offering.course_code)
        if code and VALID_COLLECTOR_COURSE_CODE.fullmatch(code):
            unique.setdefault(code, offering)

    courses = [
        {
            "course_code": code,
            "course_name": offering.course_name,
            "instructors": [instructor.name for instructor in offering.instructors],
            "semester": canonical,
        }
        for code, offering in sorted(unique.items())
    ]
    return {
        "schema_version": 1,
        "type": "ntust-gpa-collector-queue",
        "semester": canonical,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "course_count": len(courses),
        "course_offerings": len(offerings),
        "ntust_offerings": len(ntust_offerings),
        "unique_ntust_course_codes": len(courses),
        "courses": courses,
    }
