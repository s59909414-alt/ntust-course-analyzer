from __future__ import annotations

from dataclasses import dataclass

from rapidfuzz.fuzz import ratio

from backend.app.db.models import GradeRecord


@dataclass
class MatchResult:
    records: list[GradeRecord]
    confidence: float
    level: str


def match_grade_records(
    source_school: str,
    normalized_course_name: str,
    teacher_key: str,
    records: list[GradeRecord],
    course_code: str | None = None,
) -> MatchResult:
    if source_school == "NTUST" and course_code:
        direct = [
            record for record in records
            if record.source == "myntust"
            and record.source_school == "NTUST"
            and record.course_code == course_code
        ]
        if direct:
            return MatchResult(direct, 1.0, "myntust_course_code_exact")
    exact_name = [r for r in records if r.normalized_course_name == normalized_course_name]
    exact_school = [r for r in exact_name if r.source_school == source_school]
    exact = [r for r in exact_school if r.teacher_key == teacher_key]
    if exact:
        return MatchResult(exact, 1.0, "course_teacher_school_exact")
    unknown_school = [r for r in exact_name if r.source_school == "UNKNOWN" and r.teacher_key == teacher_key]
    if unknown_school:
        return MatchResult(unknown_school, 0.90, "unknown_school_fallback")
    requested_teachers = set(filter(None, teacher_key.split("|")))
    overlap_groups: dict[str, list[GradeRecord]] = {}
    for record in exact_school:
        record_teachers = set(filter(None, record.teacher_key.split("|")))
        if requested_teachers and record_teachers and requested_teachers & record_teachers:
            overlap_groups.setdefault(record.teacher_key, []).append(record)
    if overlap_groups:
        best_key = max(overlap_groups, key=lambda key: len(requested_teachers & set(key.split("|"))))
        return MatchResult(overlap_groups[best_key], 0.85, "teacher_overlap")
    fuzzy = [
        r for r in records
        if r.source_school == source_school and r.teacher_key == teacher_key and ratio(r.normalized_course_name, normalized_course_name) >= 90
    ]
    if fuzzy:
        best_name = max({r.normalized_course_name for r in fuzzy}, key=lambda name: ratio(name, normalized_course_name))
        return MatchResult([r for r in fuzzy if r.normalized_course_name == best_name], 0.75, "fuzzy_course_teacher_exact")
    return MatchResult([], 0.0, "unmatched")
