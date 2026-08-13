from __future__ import annotations

import json

import pytest
from sqlalchemy.orm import sessionmaker

from backend.app.core.config import settings
from backend.app.db.models import CourseIdentity, CourseOffering, Instructor, Semester
from backend.app.services.collector_queue import generate_collector_queue
import scripts.generate_collector_queue as queue_cli


def add_offering(db, semester, *, code: str, school: str, name: str, instructor: str) -> None:
    identity = CourseIdentity(
        source_school=school,
        course_name=name,
        normalized_course_name=name.casefold(),
        teacher_key=instructor.casefold(),
    )
    teacher = Instructor(name=instructor, normalized_name=instructor.casefold())
    db.add_all([identity, teacher])
    db.flush()
    db.add(CourseOffering(
        semester_id=semester.id,
        identity_id=identity.id,
        source_school=school,
        source_school_reason="test",
        course_code=code,
        original_course_code=code,
        course_name=name,
        normalized_course_name=name.casefold(),
        teacher_string=instructor,
        raw_data={},
        instructors=[teacher],
    ))


def seed_queue_data(db) -> None:
    semester = Semester(code="1151", display_name="115-1", source_file="test.xlsx")
    db.add(semester)
    db.flush()
    add_offering(db, semester, code="AB-123", school="NTUST", name="Course A", instructor="Teacher A")
    add_offering(db, semester, code="AB_123", school="NTUST", name="Course A Duplicate", instructor="Teacher B")
    add_offering(db, semester, code="", school="NTUST", name="No Code", instructor="Teacher C")
    add_offering(db, semester, code="NTU001", school="NTU", name="Other School", instructor="Teacher D")
    db.commit()


def test_shared_service_normalizes_semester_filters_and_deduplicates_codes(db):
    seed_queue_data(db)

    queue = generate_collector_queue(db, "115-1")

    assert queue["schema_version"] == 1
    assert queue["type"] == "ntust-gpa-collector-queue"
    assert queue["semester"] == "1151"
    assert queue["course_offerings"] == 4
    assert queue["ntust_offerings"] == 3
    assert queue["unique_ntust_course_codes"] == 1
    assert queue["course_count"] == 1
    assert queue["courses"] == [{
        "course_code": "AB123",
        "course_name": "Course A",
        "instructors": ["Teacher A"],
        "semester": "1151",
    }]


@pytest.mark.parametrize("semester_input", ["115-1", "1151"])
def test_cli_accepts_both_semester_formats_and_writes_shared_schema(
    tmp_path, db, monkeypatch, semester_input
):
    seed_queue_data(db)
    Session = sessionmaker(bind=db.get_bind(), expire_on_commit=False)
    monkeypatch.setattr(settings, "environment", "development")
    monkeypatch.setattr(queue_cli, "SessionLocal", Session)
    output_dir = tmp_path / "queues"

    exit_code = queue_cli.main([
        "--semester", semester_input,
        "--output-dir", str(output_dir),
    ])

    assert exit_code == 0
    output_path = output_dir / "ntust-collector-queue-1151.json"
    queue = json.loads(output_path.read_text(encoding="utf-8"))
    assert queue["semester"] == "1151"
    assert queue["courses"][0]["semester"] == "1151"


def test_cli_is_disabled_outside_development(monkeypatch, capsys):
    monkeypatch.setattr(settings, "environment", "production")

    assert queue_cli.main(["--semester", "1151"]) == 2
    assert "only when ENVIRONMENT=development" in capsys.readouterr().err
