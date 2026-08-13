from __future__ import annotations

import math
import statistics
from dataclasses import dataclass, asdict

from backend.app.core.config import RANKING_WEIGHTS, settings
from backend.app.db.models import GradeRecord
from backend.app.utils.semester import semester_sort_key


@dataclass
class GradeAnalysis:
    weighted_avg_gpa: float | None = None
    recent_gpa: float | None = None
    std_dev: float | None = None
    total_students: int = 0
    semester_count: int = 0
    max_gpa: float | None = None
    min_gpa: float | None = None
    latest_gpa: float | None = None
    gpa_score: float | None = None
    recent_gpa_score: float | None = None
    confidence_score: float = 0
    confidence_label: str = "資料不足"
    stability_score: float | None = None
    recommendation_score: float | None = None
    match_confidence: float = 0
    match_level: str = "unmatched"

    def to_dict(self) -> dict:
        return asdict(self)


def _round(value: float | None, digits: int = 2) -> float | None:
    return None if value is None else round(value, digits)


def gpa_to_score(gpa: float | None) -> float | None:
    if gpa is None:
        return None
    value = (gpa - settings.gpa_score_min) / (settings.gpa_score_max - settings.gpa_score_min) * 100
    return max(0.0, min(100.0, value))


def analyze_grades(records: list[GradeRecord], match_confidence: float = 1.0, match_level: str = "exact") -> GradeAnalysis:
    if not records:
        return GradeAnalysis(match_confidence=match_confidence, match_level=match_level)
    records = sorted(records, key=lambda record: semester_sort_key(record.semester), reverse=True)
    total_students = sum(record.student_count or 0 for record in records)
    if all(record.student_count for record in records):
        weighted = sum(record.gpa * record.student_count for record in records) / total_students
    else:
        known_weight = sum(record.student_count or 0 for record in records)
        weighted_total = sum(record.gpa * record.student_count for record in records if record.student_count)
        missing = [record.gpa for record in records if not record.student_count]
        weighted = (weighted_total / known_weight if known_weight else statistics.fmean(missing)) if not missing else statistics.fmean([weighted_total / known_weight] + missing) if known_weight else statistics.fmean(missing)
    recent_weights = [(record.student_count or 1) * (0.85**age) for age, record in enumerate(records)]
    recent = sum(record.gpa * weight for record, weight in zip(records, recent_weights)) / sum(recent_weights)
    std_dev = statistics.pstdev([record.gpa for record in records]) if len(records) > 1 else None
    student_factor = 1 - math.exp(-total_students / 120) if total_students else 0
    semester_factor = min(1, len(records) / 4)
    confidence = student_factor * semester_factor * 100 * match_confidence
    confidence_label = "高" if confidence >= 75 else "中" if confidence >= 40 else "低"
    stability = max(0.0, min(100.0, (1 - std_dev / 0.6) * 100)) if std_dev is not None else None
    gpa_score = gpa_to_score(weighted)
    recent_score = gpa_to_score(recent)
    recommendation = None
    if gpa_score is not None and recent_score is not None:
        stability_component = stability if stability is not None else 0
        recommendation = (
            RANKING_WEIGHTS["gpa"] * gpa_score
            + RANKING_WEIGHTS["recent"] * recent_score
            + RANKING_WEIGHTS["stability"] * stability_component
            + RANKING_WEIGHTS["confidence"] * confidence
        )
    return GradeAnalysis(
        weighted_avg_gpa=_round(weighted), recent_gpa=_round(recent), std_dev=_round(std_dev),
        total_students=total_students, semester_count=len({record.semester for record in records}),
        max_gpa=_round(max(record.gpa for record in records)), min_gpa=_round(min(record.gpa for record in records)),
        latest_gpa=_round(records[0].gpa), gpa_score=_round(gpa_score, 1), recent_gpa_score=_round(recent_score, 1),
        confidence_score=_round(confidence, 1) or 0, confidence_label=confidence_label,
        stability_score=_round(stability, 1), recommendation_score=_round(recommendation, 1),
        match_confidence=match_confidence, match_level=match_level,
    )


def aggregate_distribution(records: list[GradeRecord]) -> dict[str, int]:
    fields = ["a_plus", "a", "a_minus", "b_plus", "b", "b_minus", "c_plus", "c", "c_minus", "d", "e", "x", "fail", "withdraw"]
    labels = ["A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D", "E", "X", "不及格", "退選"]
    return {label: sum(getattr(record, field) or 0 for record in records) for field, label in zip(fields, labels)}
