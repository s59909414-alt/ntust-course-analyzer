from dataclasses import dataclass

from backend.app.db.models import SourceSchool
from backend.app.utils.normalization import normalize_course_code


@dataclass(frozen=True)
class SchoolDetection:
    school: SourceSchool
    reason: str
    warnings: tuple[str, ...] = ()


def detect_source_school(row: dict) -> SchoolDetection:
    remark = str(row.get("備註") or row.get("notes") or "")
    code = normalize_course_code(row.get("課程代碼") or row.get("course_code"))
    warnings: list[str] = []
    if "師大課程" in remark:
        school, reason = SourceSchool.NTNU, "remark_ntnu"
    elif "台大課程" in remark or "臺大課程" in remark:
        school, reason = SourceSchool.NTU, "remark_ntu"
    else:
        school, reason = SourceSchool.NTUST, "default_ntust"
    if code.startswith("3NG") and school == SourceSchool.NTU:
        warnings.append("備註判定為台大，但課碼 3NG 可能為師大")
    if code.startswith("3TG") and school == SourceSchool.NTNU:
        warnings.append("備註判定為師大，但課碼 3TG 可能為台大")
    return SchoolDetection(school, reason, tuple(warnings))

