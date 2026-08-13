from __future__ import annotations

import math
from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from backend.app.db.models import CourseIdentity, CourseOffering, GradeRecord, Instructor, Semester
from backend.app.db.session import get_db
from backend.app.services.article_service import article_response, build_dcard_search_url, get_dcard_forum
from backend.app.services.course_matcher import match_grade_records
from backend.app.services.grade_analyzer import aggregate_distribution, analyze_grades


router = APIRouter(tags=["courses"])


SCHOOL_LABELS = {"NTUST": "台科", "NTU": "台大", "NTNU": "師大", "OTHER": "其他", "UNKNOWN": "未知"}


def _all_grade_records(db: Session) -> list[GradeRecord]:
    return list(db.scalars(select(GradeRecord)))


def _match(offering: CourseOffering, grade_records: list[GradeRecord]):
    return match_grade_records(
        offering.source_school,
        offering.normalized_course_name,
        offering.identity.teacher_key,
        grade_records,
        offering.course_code,
    )


def _offering_payload(offering: CourseOffering, grade_records: list[GradeRecord]) -> dict:
    match = _match(offering, grade_records)
    analysis = analyze_grades(match.records, match.confidence, match.level).to_dict()
    dcard_forum = get_dcard_forum(offering.source_school)
    return {
        "id": offering.id,
        "semester": offering.semester.display_name,
        "course_code": offering.course_code,
        "course_name": offering.course_name,
        "teachers": [instructor.name for instructor in offering.instructors],
        "teacher_string": offering.teacher_string,
        "source_school": offering.source_school,
        "source_school_label": SCHOOL_LABELS.get(offering.source_school, offering.source_school),
        "credits": offering.credits,
        "required_elective": offering.required_elective,
        "dimension": offering.dimension,
        "classroom": offering.classroom,
        "schedule": offering.schedule,
        "notes": offering.notes,
        "student_count": offering.student_count,
        "capacity": offering.capacity,
        "is_emi": "EMI" in (offering.notes or "").upper(),
        "dcard_search_url": build_dcard_search_url(offering.course_name, offering.source_school),
        "dcard_forum_name": dcard_forum["name"] if dcard_forum else "Dcard 全站",
        "analysis": analysis,
    }


@router.get("/semesters")
def semesters(db: Session = Depends(get_db)):
    rows = list(db.scalars(select(Semester).order_by(Semester.code.desc())))
    return [{"code": row.code, "display_name": row.display_name, "course_count": len(row.offerings), "imported_at": row.imported_at} for row in rows]


@router.get("/courses")
def list_courses(
    semester: str | None = None,
    search: str | None = None,
    teacher: str | None = None,
    source_school: str | None = None,
    required_elective: str | None = None,
    weekday: str | None = None,
    dimension: str | None = None,
    credits: float | None = None,
    min_gpa: float | None = None,
    has_gpa: bool | None = None,
    min_confidence: float | None = None,
    emi: bool | None = None,
    sort: str = "recommendation_score",
    order: str = "desc",
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    if semester is None:
        current = db.scalar(select(Semester).order_by(Semester.code.desc()))
        if not current:
            return {"items": [], "total": 0, "page": page, "page_size": page_size, "pages": 0}
        semester = current.code
    semester = semester.replace("-", "")
    stmt = (
        select(CourseOffering)
        .join(CourseOffering.semester)
        .options(selectinload(CourseOffering.instructors), selectinload(CourseOffering.identity), selectinload(CourseOffering.semester))
        .where(Semester.code == semester)
    )
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(or_(CourseOffering.course_name.ilike(term), CourseOffering.course_code.ilike(term), CourseOffering.teacher_string.ilike(term)))
    if teacher:
        stmt = stmt.where(CourseOffering.teacher_string.ilike(f"%{teacher}%"))
    if source_school:
        stmt = stmt.where(CourseOffering.source_school == source_school.upper())
    if required_elective:
        stmt = stmt.where(CourseOffering.required_elective == required_elective)
    if weekday:
        stmt = stmt.where(CourseOffering.schedule.ilike(f"%{weekday}%"))
    if dimension:
        stmt = stmt.where(CourseOffering.dimension == dimension)
    if credits is not None:
        stmt = stmt.where(CourseOffering.credits == credits)
    if emi is not None:
        stmt = stmt.where(CourseOffering.notes.ilike("%EMI%") if emi else ~CourseOffering.notes.ilike("%EMI%"))
    offerings = list(db.scalars(stmt))
    grade_records = _all_grade_records(db)
    items = [_offering_payload(offering, grade_records) for offering in offerings]
    if min_gpa is not None:
        items = [item for item in items if item["analysis"]["weighted_avg_gpa"] is not None and item["analysis"]["weighted_avg_gpa"] >= min_gpa]
    if has_gpa is not None:
        items = [item for item in items if (item["analysis"]["weighted_avg_gpa"] is not None) == has_gpa]
    if min_confidence is not None:
        items = [item for item in items if item["analysis"]["confidence_score"] >= min_confidence]

    gpa_values = sorted(item["analysis"]["weighted_avg_gpa"] for item in items if item["analysis"]["weighted_avg_gpa"] is not None)
    for item in items:
        gpa = item["analysis"]["weighted_avg_gpa"]
        percentile = None
        if gpa is not None and gpa_values:
            percentile = round(sum(value <= gpa for value in gpa_values) / len(gpa_values) * 100, 1)
        item["analysis"]["percentile"] = percentile

    def sort_value(item):
        analysis = item["analysis"]
        mapping = {
            "recommendation_score": analysis["recommendation_score"], "gpa": analysis["weighted_avg_gpa"],
            "recent_gpa": analysis["recent_gpa"], "confidence": analysis["confidence_score"],
            "students": analysis["total_students"], "course_name": item["course_name"], "course_code": item["course_code"],
        }
        value = mapping.get(sort, analysis["recommendation_score"])
        return (value is not None, value if value is not None else "")

    items.sort(key=sort_value, reverse=order.lower() == "desc")
    total = len(items)
    start = (page - 1) * page_size
    return {"items": items[start:start + page_size], "total": total, "page": page, "page_size": page_size, "pages": math.ceil(total / page_size) if total else 0}


def _get_offering(db: Session, course_id: int) -> CourseOffering:
    offering = db.scalar(
        select(CourseOffering).options(
            selectinload(CourseOffering.instructors), selectinload(CourseOffering.identity), selectinload(CourseOffering.semester)
        ).where(CourseOffering.id == course_id)
    )
    if not offering:
        raise HTTPException(404, detail="找不到課程")
    return offering


@router.get("/courses/{course_id}")
def course_detail(course_id: int, db: Session = Depends(get_db)):
    offering = _get_offering(db, course_id)
    grade_records = _all_grade_records(db)
    payload = _offering_payload(offering, grade_records)
    match = _match(offering, grade_records)
    payload["grade_distribution"] = aggregate_distribution(match.records)
    payload["source_school_name"] = {
        "NTUST": "國立臺灣科技大學", "NTU": "國立臺灣大學", "NTNU": "國立臺灣師範大學",
        "OTHER": "其他學校", "UNKNOWN": "未知",
    }.get(offering.source_school)
    payload["raw_data"] = offering.raw_data
    return payload


@router.get("/courses/{course_id}/history")
def course_history(course_id: int, db: Session = Depends(get_db)):
    offering = _get_offering(db, course_id)
    match = _match(offering, _all_grade_records(db))
    return [
        {"semester": record.semester[:-1] + "-" + record.semester[-1], "gpa": record.gpa, "student_count": record.student_count,
         "source": record.source, "distribution": aggregate_distribution([record])}
        for record in sorted(match.records, key=lambda row: row.semester, reverse=True)
    ]


@router.get("/courses/{course_id}/comparison")
def course_comparison(course_id: int, db: Session = Depends(get_db)):
    offering = _get_offering(db, course_id)
    records = list(db.scalars(select(GradeRecord).where(
        GradeRecord.source_school == offering.source_school,
        GradeRecord.normalized_course_name == offering.normalized_course_name,
    )))
    groups: dict[str, list[GradeRecord]] = defaultdict(list)
    for record in records:
        groups[record.teacher_key].append(record)
    result = []
    for teacher_key, group in groups.items():
        analysis = analyze_grades(group).to_dict()
        result.append({"teacher_key": teacher_key, "teachers": group[0].instructors or teacher_key, "analysis": analysis})
    return sorted(result, key=lambda item: item["analysis"]["weighted_avg_gpa"] or -1, reverse=True)


@router.get("/courses/{course_id}/articles")
def course_articles(course_id: int, db: Session = Depends(get_db)):
    offering = _get_offering(db, course_id)
    return article_response(db, offering)
