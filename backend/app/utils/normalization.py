import re
import unicodedata


INVISIBLE_RE = re.compile(r"[\u200b-\u200f\u2060\ufeff]")
TEACHER_SEPARATOR_RE = re.compile(r"[,，、;；/／&＆\n]+")


def _normalize_text(value: object | None) -> str:
    if value is None:
        return ""
    text = unicodedata.normalize("NFKC", str(value))
    text = INVISIBLE_RE.sub("", text).replace("\u3000", " ")
    return re.sub(r"\s+", " ", text).strip()


def normalize_course_name(value: object | None) -> str:
    return _normalize_text(value).replace("（", "(").replace("）", ")").casefold()


def normalize_instructor_name(value: object | None) -> str:
    return re.sub(r"\s+", "", _normalize_text(value)).casefold()


def normalize_course_code(value: object | None) -> str:
    return re.sub(r"[\s\-_]+", "", _normalize_text(value)).upper()


def split_instructors(value: object | None) -> list[str]:
    raw = _normalize_text(value)
    if not raw:
        return []
    values = [part.strip() for part in TEACHER_SEPARATOR_RE.split(raw) if part.strip()]
    unique: dict[str, str] = {}
    for name in values:
        key = normalize_instructor_name(name)
        if key:
            unique.setdefault(key, name)
    return list(unique.values())


def canonical_teacher_key(value: object | list[str] | None) -> str:
    names = value if isinstance(value, list) else split_instructors(value)
    return "|".join(sorted({normalize_instructor_name(name) for name in names if normalize_instructor_name(name)}))

