from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Callable

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from backend.app.core.config import settings
from backend.app.db.models import CourseOffering, GradeRecord, Semester, SyncJob
from backend.app.db.session import SessionLocal
from backend.app.providers.grades.myntust import (
    GradeProviderResult,
    MyNTUSTAccessDenied,
    MyNTUSTGradeProvider,
)
from backend.app.utils.normalization import normalize_course_code
from backend.app.utils.semester import generate_semesters, parse_semester


@dataclass(frozen=True)
class SyncPlan:
    target_semester: str | None
    course_count: int
    course_codes: tuple[str, ...]
    semesters: tuple[str, ...]
    estimated_requests: int
    existing_records: int
    missing_requests: int


@dataclass
class SyncSummary:
    plan: SyncPlan
    requests: int = 0
    inserted: int = 0
    updated: int = 0
    skipped: int = 0
    no_content: int = 0
    failed: int = 0
    processed: int = 0
    errors: list[str] = field(default_factory=list)
    no_history_course_codes: list[str] = field(default_factory=list)


def build_sync_plan(
    db: Session,
    *,
    target_semester: str | None = None,
    min_semester: str | int | None = None,
    max_semester: str | int | None = None,
    course_code: str | None = None,
    force: bool = False,
) -> SyncPlan:
    target = parse_semester(target_semester) if target_semester else None
    minimum = parse_semester(min_semester if min_semester is not None else settings.myntust_min_semester)
    maximum = parse_semester(max_semester if max_semester is not None else target or minimum)
    semesters = tuple(generate_semesters(minimum, maximum))

    stmt = (
        select(CourseOffering)
        .join(CourseOffering.semester)
        .options(
            selectinload(CourseOffering.identity),
            selectinload(CourseOffering.instructors),
            selectinload(CourseOffering.semester),
        )
        .where(CourseOffering.source_school == "NTUST")
    )
    if target:
        stmt = stmt.where(Semester.code == target)
    normalized_code = normalize_course_code(course_code) if course_code else None
    if normalized_code:
        stmt = stmt.where(CourseOffering.course_code == normalized_code)

    offerings = list(db.scalars(stmt))
    unique_codes = tuple(sorted({normalize_course_code(row.course_code) for row in offerings if row.course_code}))
    pairs = {(code, semester) for code in unique_codes for semester in semesters}
    existing_pairs: set[tuple[str, str]] = set()
    if unique_codes and semesters:
        rows = db.execute(
            select(GradeRecord.course_code, GradeRecord.semester).where(
                GradeRecord.source == "myntust",
                GradeRecord.course_code.in_(unique_codes),
                GradeRecord.semester.in_(semesters),
            )
        )
        existing_pairs = {(normalize_course_code(code), semester) for code, semester in rows if code}
    existing_count = len(pairs & existing_pairs)
    return SyncPlan(
        target_semester=target,
        course_count=len(unique_codes),
        course_codes=unique_codes,
        semesters=semesters,
        estimated_requests=len(pairs),
        existing_records=existing_count,
        missing_requests=len(pairs) if force else len(pairs - existing_pairs),
    )


def _offering_by_code(db: Session, course_code: str, target_semester: str | None) -> CourseOffering | None:
    stmt = (
        select(CourseOffering)
        .join(CourseOffering.semester)
        .options(selectinload(CourseOffering.identity), selectinload(CourseOffering.instructors))
        .where(CourseOffering.source_school == "NTUST", CourseOffering.course_code == course_code)
        .order_by(Semester.code.desc())
    )
    if target_semester:
        stmt = stmt.where(Semester.code == target_semester)
    return db.scalar(stmt)


def save_myntust_result(
    db: Session,
    result: GradeProviderResult,
    offering: CourseOffering,
    *,
    force: bool = False,
) -> str:
    existing = db.scalar(
        select(GradeRecord).where(
            GradeRecord.source == "myntust",
            GradeRecord.course_code == result.course_code,
            GradeRecord.semester == result.semester,
        )
    )
    if existing is not None and not force:
        return "skipped"
    if result.gpa is None:
        return "skipped"

    grades = {str(key).strip().upper(): value for key, value in result.grades.items()}
    values = {
        "semester": result.semester,
        "course_code": result.course_code,
        "source_school": "NTUST",
        "course_name": result.course_name or offering.course_name,
        "normalized_course_name": offering.normalized_course_name,
        "instructors": offering.teacher_string,
        "teacher_key": offering.identity.teacher_key,
        "gpa": result.gpa,
        "student_count": result.total,
        "a_plus": grades.get("A+"),
        "a": grades.get("A"),
        "a_minus": grades.get("A-"),
        "b_plus": grades.get("B+"),
        "b": grades.get("B"),
        "b_minus": grades.get("B-"),
        "c_plus": grades.get("C+"),
        "c": grades.get("C"),
        "c_minus": grades.get("C-"),
        "d": grades.get("D"),
        "e": grades.get("E"),
        "fail": grades.get("F"),
        "x": grades.get("X"),
        "withdraw": grades.get("W"),
        "source": "myntust",
        "source_reference": result.source_reference,
        "raw_data": {
            **result.raw_data,
            "like_cnt": result.like_count,
            "dislike_cnt": result.dislike_count,
            "parse_warnings": list(result.warnings),
        },
        "fetched_at": datetime.now(timezone.utc),
    }
    if existing is None:
        db.add(GradeRecord(**values))
        return "inserted"
    for key, value in values.items():
        setattr(existing, key, value)
    return "updated"


async def sync_myntust(
    db: Session,
    *,
    target_semester: str | None = None,
    min_semester: str | int | None = None,
    max_semester: str | int | None = None,
    course_code: str | None = None,
    force: bool = False,
    dry_run: bool = False,
    job: SyncJob | None = None,
    provider: MyNTUSTGradeProvider | None = None,
    progress: Callable[[str], None] | None = None,
) -> SyncSummary:
    plan = build_sync_plan(
        db,
        target_semester=target_semester,
        min_semester=min_semester,
        max_semester=max_semester,
        course_code=course_code,
        force=force,
    )
    summary = SyncSummary(plan=plan, skipped=0 if force else plan.existing_records)
    if dry_run:
        return summary

    existing_pairs = set(
        db.execute(
            select(GradeRecord.course_code, GradeRecord.semester).where(
                GradeRecord.source == "myntust",
                GradeRecord.course_code.in_(plan.course_codes or ("",)),
                GradeRecord.semester.in_(plan.semesters or ("",)),
            )
        ).all()
    )
    pairs = [
        (code, semester)
        for code in plan.course_codes
        for semester in plan.semesters
        if force or (code, semester) not in existing_pairs
    ]

    if job:
        job.status = "running"
        job.total = len(pairs)
        job.skipped = summary.skipped
        job.started_at = datetime.now(timezone.utc)
        db.commit()

    active_provider = provider or MyNTUSTGradeProvider()
    owns_provider = provider is None
    course_hits = {code: 0 for code in plan.course_codes}
    fatal_error: MyNTUSTAccessDenied | None = None
    try:
        if owns_provider:
            await active_provider.__aenter__()
        for code, semester in pairs:
            if job:
                db.refresh(job)
                if job.status == "cancelled":
                    break
                job.current_course = f"{code} / {semester}"
                db.commit()
            try:
                summary.requests += 1
                result = await active_provider.fetch_grade(code, semester)
                if result is None:
                    summary.no_content += 1
                    message = f"{code} {semester}: no content"
                elif result.gpa is None:
                    summary.skipped += 1
                    message = f"{code} {semester}: skipped (missing GPA)"
                else:
                    offering = _offering_by_code(db, code, plan.target_semester)
                    if offering is None:
                        raise RuntimeError(f"Course offering not found: {code}")
                    outcome = save_myntust_result(db, result, offering, force=force)
                    setattr(summary, outcome, getattr(summary, outcome) + 1)
                    course_hits[code] += 1
                    db.commit()
                    message = f"{code} {semester}: {outcome}, GPA={result.gpa}, students={result.total}"
                summary.processed += 1
                if progress:
                    progress(message)
            except MyNTUSTAccessDenied as exc:
                summary.failed += 1
                summary.processed += 1
                summary.errors.append(f"{code} {semester}: {exc}")
                if job:
                    job.last_error = str(exc)
                fatal_error = exc
            except Exception as exc:
                db.rollback()
                summary.failed += 1
                summary.processed += 1
                error = f"{code} {semester}: {type(exc).__name__}: {exc}"
                summary.errors.append(error)
                if progress:
                    progress(error)
            finally:
                if job:
                    job.requests = summary.requests
                    job.processed = summary.processed
                    job.success = summary.inserted + summary.updated
                    job.inserted = summary.inserted
                    job.updated = summary.updated
                    job.skipped = summary.skipped
                    job.no_content = summary.no_content
                    job.failed = summary.failed
                    job.errors = summary.errors[-100:]
                    job.last_error = summary.errors[-1] if summary.errors else None
                    db.commit()
            if fatal_error is not None:
                break
    finally:
        if owns_provider:
            await active_provider.close()

    summary.no_history_course_codes = [code for code, count in course_hits.items() if count == 0]
    if job:
        job.status = "completed" if summary.failed == 0 else "failed"
        job.current_course = None
        job.finished_at = datetime.now(timezone.utc)
        db.commit()
    if fatal_error is not None:
        raise fatal_error
    return summary


async def run_grade_sync(job_id: int, semester_code: str) -> None:
    with SessionLocal() as db:
        job = db.get(SyncJob, job_id)
        if job is None:
            return
        try:
            await sync_myntust(db, target_semester=semester_code, max_semester=semester_code, job=job)
        except Exception as exc:
            db.rollback()
            job = db.get(SyncJob, job_id)
            if job:
                job.status = "failed"
                if job.finished_at is None:
                    job.failed += 1
                job.last_error = f"{type(exc).__name__}: {exc}"
                job.errors = [*(job.errors or []), job.last_error][-100:]
                job.finished_at = job.finished_at or datetime.now(timezone.utc)
                db.commit()
