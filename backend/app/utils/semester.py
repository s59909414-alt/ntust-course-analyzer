import re


def parse_semester(value: object) -> str:
    text = str(value).strip()
    match = re.fullmatch(r"(\d{2,3})\s*[-_/]?\s*([12])", text)
    if not match:
        raise ValueError("學期格式不正確，請使用例如 115-1")
    return f"{int(match.group(1))}{match.group(2)}"


def display_semester(value: object) -> str:
    canonical = parse_semester(value)
    return f"{canonical[:-1]}-{canonical[-1]}"


def semester_sort_key(value: object) -> int:
    try:
        return int(parse_semester(value))
    except ValueError:
        return -1


def generate_semesters(min_semester: object, max_semester: object) -> list[str]:
    """Return inclusive ROC academic semesters, limited to term 1 and term 2."""
    start = parse_semester(min_semester)
    end = parse_semester(max_semester)
    if int(start) > int(end):
        raise ValueError("min_semester must not be later than max_semester")
    semesters: list[str] = []
    for year in range(int(start[:-1]), int(end[:-1]) + 1):
        for term in (1, 2):
            value = f"{year}{term}"
            if int(start) <= int(value) <= int(end):
                semesters.append(value)
    return semesters
