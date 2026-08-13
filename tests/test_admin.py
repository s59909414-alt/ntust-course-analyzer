from io import BytesIO

from sqlalchemy import func, select

from backend.app.core.admin_security import hash_admin_password
from backend.app.core.config import settings
from backend.app.db.models import CourseOffering


def configure_admin(monkeypatch):
    monkeypatch.setattr(settings, "admin_password_hash", hash_admin_password("correct-horse-battery"))
    monkeypatch.setattr(settings, "admin_session_secret", "test-session-secret-that-is-long-enough")
    monkeypatch.setattr(settings, "environment", "development")


def test_unauthenticated_admin_import_is_denied(client):
    response = client.post(
        "/api/admin/semesters/import",
        data={"semester": "115-1", "replace": "false"},
        files={"file": ("courses.xlsx", BytesIO(b"not-an-excel"), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert response.status_code == 401


def test_authenticated_import_requires_csrf_and_is_allowed(client, monkeypatch):
    configure_admin(monkeypatch)
    login = client.post("/api/admin/auth/login", json={"password": "correct-horse-battery"})
    assert login.status_code == 200
    csrf = login.json()["csrf_token"]
    files = {"file": ("courses.xlsx", BytesIO(b"test"), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    denied = client.post("/api/admin/semesters/import", data={"semester": "115-1"}, files=files)
    assert denied.status_code == 403

    monkeypatch.setattr(
        "backend.app.api.admin.import_semester",
        lambda *_args, **_kwargs: {"semester": "115-1", "valid_offerings": 2, "errors": 0},
    )
    allowed = client.post(
        "/api/admin/semesters/import",
        data={"semester": "115-1", "replace": "false"},
        files={"file": ("courses.xlsx", BytesIO(b"test"), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
        headers={"X-CSRF-Token": csrf},
    )
    assert allowed.status_code == 200
    assert allowed.json()["valid_offerings"] == 2


def test_public_api_is_read_only_and_allowed(client, db):
    before = db.scalar(select(func.count(CourseOffering.id)))
    assert client.get("/api/courses").status_code == 200
    assert db.scalar(select(func.count(CourseOffering.id))) == before
    assert client.post("/api/grades/sync").status_code == 401

