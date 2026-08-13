import asyncio

from sqlalchemy import func, select

from backend.app.db.models import CourseIdentity, CourseOffering, GradeRecord, Semester
from backend.app.providers.grades.myntust import GradeProviderResult
from backend.app.services.grade_sync import build_sync_plan, sync_myntust
from backend.app.utils.semester import generate_semesters


def seed_offerings(db):
    semester = Semester(code="1151", display_name="115-1", source_file="test.xlsx")
    ntust_identity = CourseIdentity(
        source_school="NTUST", course_name="工程倫理", normalized_course_name="工程倫理", teacher_key="王老師"
    )
    ntu_identity = CourseIdentity(
        source_school="NTU", course_name="外校課", normalized_course_name="外校課", teacher_key="李老師"
    )
    db.add_all([semester, ntust_identity, ntu_identity])
    db.flush()
    db.add_all([
        CourseOffering(
            semester_id=semester.id, identity_id=ntust_identity.id, source_school="NTUST",
            source_school_reason="default_ntust", course_code="ECG003301", original_course_code="ECG003301",
            course_name="工程倫理", normalized_course_name="工程倫理", teacher_string="王老師",
            raw_data={},
        ),
        CourseOffering(
            semester_id=semester.id, identity_id=ntu_identity.id, source_school="NTU",
            source_school_reason="note", course_code="NTU001", original_course_code="NTU001",
            course_name="外校課", normalized_course_name="外校課", teacher_string="李老師",
            raw_data={},
        ),
    ])
    db.commit()


class FakeProvider:
    def __init__(self, gpa=3.62):
        self.gpa = gpa
        self.calls = []

    async def fetch_grade(self, code, semester):
        self.calls.append((code, semester))
        return GradeProviderResult(
            course_code=code,
            semester=semester,
            course_name="工程倫理",
            gpa=self.gpa,
            total=186,
            grades={"A+": 50, "X": 2},
            like_count=4,
            dislike_count=1,
            source_reference=f"https://myntust.com/api/grades/{code}/{semester}",
            raw_data={"course_no": code, "semester": semester},
        )


def test_semester_generation_includes_only_term_one_and_two():
    assert generate_semesters("1132", "1151") == ["1132", "1141", "1142", "1151"]


def test_plan_uses_only_ntust_and_skips_existing(db):
    seed_offerings(db)
    db.add(GradeRecord(
        semester="1141", course_code="ECG003301", source_school="NTUST", course_name="工程倫理",
        normalized_course_name="工程倫理", instructors="王老師", teacher_key="王老師", gpa=3.1,
        source="myntust", source_reference="existing", raw_data={},
    ))
    db.commit()
    plan = build_sync_plan(db, target_semester="1151", min_semester="1141", max_semester="1142")
    assert plan.course_codes == ("ECG003301",)
    assert plan.estimated_requests == 2
    assert plan.existing_records == 1 and plan.missing_requests == 1


def test_sync_inserts_then_skips_duplicate_and_force_updates(db):
    seed_offerings(db)
    first = FakeProvider(3.62)
    summary = asyncio.run(sync_myntust(
        db, target_semester="1151", min_semester="1141", max_semester="1142", provider=first
    ))
    assert summary.inserted == 2 and summary.requests == 2
    assert first.calls == [("ECG003301", "1141"), ("ECG003301", "1142")]
    record = db.scalar(select(GradeRecord).where(GradeRecord.semester == "1142"))
    assert record.course_code == "ECG003301" and record.x == 2
    assert record.raw_data["like_cnt"] == 4

    duplicate = FakeProvider(2.0)
    skipped = asyncio.run(sync_myntust(
        db, target_semester="1151", min_semester="1141", max_semester="1142", provider=duplicate
    ))
    assert skipped.requests == 0 and skipped.skipped == 2 and duplicate.calls == []

    forced = FakeProvider(4.0)
    updated = asyncio.run(sync_myntust(
        db, target_semester="1151", min_semester="1141", max_semester="1142", force=True, provider=forced
    ))
    assert updated.updated == 2 and updated.requests == 2
    assert db.scalar(select(func.count(GradeRecord.id))) == 2
    assert db.scalar(select(GradeRecord.gpa).where(GradeRecord.semester == "1142")) == 4.0
