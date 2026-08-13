import json
from io import BytesIO

import pytest
from sqlalchemy import func, select

from backend.app.core.admin_security import hash_admin_password
from backend.app.core.config import settings
from backend.app.db.models import CourseIdentity, CourseOffering, GradeRecord, Semester
from backend.app.services.collector_importer import (
    CollectorCredentialError,
    import_collector_export,
    load_collector_export,
)


def collector_payload(records=None, **extra):
    return {
        "schema_version": 1,
        "source": "myntust-browser",
        "exported_at": "2026-08-12T00:00:00Z",
        "record_count": len(records or []),
        "course_count": 1,
        "records": records or [],
        **extra,
    }


def collector_record(**overrides):
    value = {
        "course_no": "ECG003301",
        "semester": 1142,
        "course_name": "工程倫理",
        "gpa": 3.62,
        "total": 186,
        "grades": {"A+": 22, "A": 60, "X": 2},
        "captured_at": "2026-08-12T00:00:00Z",
        "source": "myntust-browser",
        "capture_method": "network",
    }
    value.update(overrides)
    return value


def seed_offering(db, *, source_school="NTUST", course_code="ECG003301"):
    semester = db.scalar(select(Semester).where(Semester.code == "1151"))
    if not semester:
        semester = Semester(code="1151", display_name="115-1", source_file="test.xlsx")
        db.add(semester)
        db.flush()
    identity = CourseIdentity(
        source_school=source_school,
        course_name="工程倫理",
        normalized_course_name="工程倫理",
        teacher_key="王老師",
    )
    db.add(identity)
    db.flush()
    offering = CourseOffering(
        semester_id=semester.id,
        identity_id=identity.id,
        source_school=source_school,
        source_school_reason="test",
        course_code=course_code,
        original_course_code=course_code,
        course_name="工程倫理",
        normalized_course_name="工程倫理",
        teacher_string="王老師",
        raw_data={},
    )
    db.add(offering)
    db.commit()
    return offering


def test_valid_collector_import_matches_ntust_and_updates_public_statistics(db, client):
    offering = seed_offering(db)
    report = import_collector_export(db, collector_payload([collector_record()]))
    assert report == {
        "records_received": 1, "records_valid": 1, "inserted": 1, "updated": 0,
        "skipped": 0, "invalid": 0, "courses_matched": 1, "courses_unmatched": 0, "errors": [],
    }
    record = db.scalar(select(GradeRecord))
    assert record.source == "myntust" and record.course_code == "ECG003301"
    assert record.x == 2 and record.raw_data["import_method"] == "browser_collector"
    detail = client.get(f"/api/courses/{offering.id}").json()
    assert detail["analysis"]["weighted_avg_gpa"] == 3.62
    assert detail["analysis"]["semester_count"] == 1


def test_duplicate_import_updates_existing_canonical_record(db):
    seed_offering(db)
    import_collector_export(db, collector_payload([collector_record(gpa=2.5)]))
    report = import_collector_export(db, collector_payload([collector_record(gpa=4.0)]))
    assert report["inserted"] == 0 and report["updated"] == 1
    assert db.scalar(select(func.count(GradeRecord.id))) == 1
    assert db.scalar(select(GradeRecord.gpa)) == 4.0


def test_duplicate_records_inside_one_export_are_deduplicated(db):
    seed_offering(db)
    report = import_collector_export(db, collector_payload([
        collector_record(gpa=2.5),
        collector_record(gpa=4.1),
    ]))
    assert report["inserted"] == 1 and report["updated"] == 1
    assert db.scalar(select(func.count(GradeRecord.id))) == 1
    assert db.scalar(select(GradeRecord.gpa)) == 4.1


def test_importer_accepts_more_than_one_thousand_records_without_losing_valid_data(db):
    seed_offering(db)
    records = [collector_record(gpa=3.0 + (index % 10) / 10) for index in range(1001)]
    report = import_collector_export(db, collector_payload(records))
    assert report["records_received"] == 1001
    assert report["records_valid"] == 1001
    assert report["inserted"] == 1 and report["updated"] == 1000
    assert db.scalar(select(func.count(GradeRecord.id))) == 1


def test_collector_updates_existing_server_provider_record(db):
    seed_offering(db)
    db.add(GradeRecord(
        semester="1142", course_code="ECG003301", source_school="NTUST", course_name="工程倫理",
        normalized_course_name="工程倫理", instructors="王老師", teacher_key="王老師", gpa=2.0,
        source="myntust", source_reference="https://myntust.com/api/grades/ECG003301/1142", raw_data={},
    ))
    db.commit()
    report = import_collector_export(db, collector_payload([collector_record(gpa=3.8)]))
    assert report["updated"] == 1
    assert db.scalar(select(GradeRecord.gpa)) == 3.8


def test_invalid_semester_is_reported_and_malformed_grades_are_isolated(db):
    seed_offering(db)
    report = import_collector_export(db, collector_payload([
        collector_record(semester=1143),
        collector_record(grades="not-json"),
    ]))
    assert report["invalid"] == 1 and report["inserted"] == 1
    record = db.scalar(select(GradeRecord))
    assert record.a_plus is None and record.a is None


def test_ntu_offering_does_not_match_collector(db):
    seed_offering(db, source_school="NTU", course_code="NTU001")
    report = import_collector_export(db, collector_payload([collector_record(course_no="NTU001")]))
    assert report["courses_matched"] == 0 and report["courses_unmatched"] == 1
    assert db.scalar(select(GradeRecord.source_school)) == "NTUST"


def test_credential_containing_json_is_rejected():
    unsafe = collector_payload([collector_record()], Authorization="Bearer secret-value")
    with pytest.raises(CollectorCredentialError):
        load_collector_export(json.dumps(unsafe).encode())

    har_like = collector_payload([collector_record()], headers=[{"name": "Cookie", "value": "session=secret"}])
    with pytest.raises(CollectorCredentialError):
        load_collector_export(json.dumps(har_like).encode())


def _login(client, monkeypatch):
    monkeypatch.setattr(settings, "admin_password_hash", hash_admin_password("collector-admin"))
    monkeypatch.setattr(settings, "admin_session_secret", "collector-test-session-secret-long-enough")
    monkeypatch.setattr(settings, "environment", "development")
    response = client.post("/api/admin/auth/login", json={"password": "collector-admin"})
    return response.json()["csrf_token"]


def test_collector_endpoint_requires_admin(client):
    response = client.post(
        "/api/admin/grades/import/myntust-browser",
        files={"file": ("collector.json", BytesIO(json.dumps(collector_payload([])).encode()), "application/json")},
    )
    assert response.status_code == 401


def test_admin_can_upload_collector_json(client, db, monkeypatch):
    seed_offering(db)
    csrf = _login(client, monkeypatch)
    response = client.post(
        "/api/admin/grades/import/myntust-browser",
        files={"file": ("collector.json", BytesIO(json.dumps(collector_payload([collector_record()])).encode()), "application/json")},
        headers={"X-CSRF-Token": csrf},
    )
    assert response.status_code == 200
    assert response.json()["inserted"] == 1


def test_admin_endpoint_rejects_credential_export(client, monkeypatch):
    csrf = _login(client, monkeypatch)
    unsafe = collector_payload([collector_record()], Cookie="myntust_session=secret")
    response = client.post(
        "/api/admin/grades/import/myntust-browser",
        files={"file": ("collector.json", BytesIO(json.dumps(unsafe).encode()), "application/json")},
        headers={"X-CSRF-Token": csrf},
    )
    assert response.status_code == 400
    assert "登入資訊" in response.json()["detail"]


def test_collector_queue_contains_unique_ntust_codes_only(client, db, monkeypatch):
    seed_offering(db, source_school="NTUST", course_code="ECG003301")
    seed_offering(db, source_school="NTU", course_code="NTU001")
    csrf = _login(client, monkeypatch)
    assert csrf
    response = client.get("/api/admin/grades/collector-queue", params={"semester": "115-1"})
    assert response.status_code == 200
    queue = response.json()
    assert queue["type"] == "ntust-gpa-collector-queue"
    assert queue["course_offerings"] == 2
    assert queue["ntust_offerings"] == 1
    assert queue["unique_ntust_course_codes"] == 1
    assert [course["course_code"] for course in queue["courses"]] == ["ECG003301"]
    assert queue["courses"][0]["semester"] == "1151"


def test_collector_queue_requires_admin(client):
    response = client.get("/api/admin/grades/collector-queue", params={"semester": "1151"})
    assert response.status_code == 401
