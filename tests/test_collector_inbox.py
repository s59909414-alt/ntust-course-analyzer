from __future__ import annotations

import importlib
import json
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import sessionmaker

from backend.app.core.config import settings
from backend.app.db.models import GradeRecord
from backend.app.services.collector_inbox import (
    CollectorInboxPaths,
    CollectorInboxService,
    collector_inbox_enabled,
    collector_inbox_status,
)
from scripts.import_collector_inbox import main as collector_cli_main


def payload(*, credentials: bool = False) -> dict:
    result = {
        "schema_version": 1,
        "source": "myntust-browser",
        "exported_at": "2026-08-12T00:00:00Z",
        "record_count": 1,
        "course_count": 1,
        "records": [
            {
                "course_no": "ECG003301",
                "semester": 1142,
                "course_name": "Calculus",
                "gpa": 3.62,
                "total": 186,
                "grades": {"A+": 22, "A": 60},
                "captured_at": "2026-08-12T00:00:00Z",
                "capture_method": "network",
            }
        ],
    }
    if credentials:
        result["Cookie"] = "myntust_session=do-not-store-this"
    return result


def make_paths(tmp_path: Path) -> CollectorInboxPaths:
    return CollectorInboxPaths(
        inbox=tmp_path / "inbox",
        processed=tmp_path / "processed",
        failed=tmp_path / "failed",
        reports=tmp_path / "reports",
    )


def make_service(tmp_path: Path, db, *, ready_after_seconds: float = 2.0) -> CollectorInboxService:
    Session = sessionmaker(bind=db.get_bind(), expire_on_commit=False)
    return CollectorInboxService(
        paths=make_paths(tmp_path),
        session_factory=Session,
        ready_after_seconds=ready_after_seconds,
    )


def write_payload(path: Path, value: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value), encoding="utf-8")


def test_new_file_requires_two_stable_scans_before_detection(tmp_path, db):
    service = make_service(tmp_path, db, ready_after_seconds=60)
    source = service.paths.inbox / "collector.json"
    write_payload(source, payload())

    assert service.scan_once() == []
    results = service.scan_once()

    assert results[0]["status"] == "success"
    assert not source.exists()
    assert (service.paths.processed / "collector.json").exists()


def test_valid_file_imports_moves_to_processed_and_writes_report(tmp_path, db):
    service = make_service(tmp_path, db)
    source = service.paths.inbox / "valid.json"
    write_payload(source, payload())

    result = service.scan_once(force=True)[0]

    assert result["status"] == "success"
    assert result["inserted"] == 1
    assert (service.paths.processed / "valid.json").exists()
    report = json.loads(next(service.paths.reports.glob("collector-*.json")).read_text(encoding="utf-8"))
    assert report["source_file"] == "valid.json"
    assert report["status"] == "success"
    assert report["report"]["inserted"] == 1
    assert db.scalar(select(GradeRecord.gpa)) == 3.62


def test_invalid_json_moves_to_failed_and_is_not_retried(tmp_path, db):
    service = make_service(tmp_path, db)
    source = service.paths.inbox / "broken.json"
    source.write_text("not json", encoding="utf-8")

    result = service.scan_once(force=True)[0]

    assert result["status"] == "failed"
    assert (service.paths.failed / "broken.json").exists()
    assert service.scan_once(force=True) == []


def test_credential_export_is_rejected_without_leaking_secret_to_report(tmp_path, db):
    service = make_service(tmp_path, db)
    source = service.paths.inbox / "unsafe.json"
    write_payload(source, payload(credentials=True))

    result = service.scan_once(force=True)[0]

    assert result["status"] == "failed"
    assert (service.paths.failed / "unsafe.json").exists()
    report_text = next(service.paths.reports.glob("collector-*.json")).read_text(encoding="utf-8")
    assert "do-not-store-this" not in report_text
    assert "har" in report_text.lower() and "cookie" in report_text.lower()


def test_duplicate_content_hash_skips_database_work_and_does_not_duplicate_gpa(tmp_path, db):
    service = make_service(tmp_path, db)
    first = service.paths.inbox / "first.json"
    write_payload(first, payload())
    assert service.scan_once(force=True)[0]["status"] == "success"

    second = service.paths.inbox / "same-content.json"
    write_payload(second, payload())
    duplicate = service.scan_once(force=True)[0]

    assert duplicate["status"] == "already_imported"
    assert duplicate["inserted"] == 0 and duplicate["updated"] == 0
    assert db.scalar(select(func.count(GradeRecord.id))) == 1
    assert (service.paths.processed / "same-content.json").exists()


def test_watcher_enablement_is_development_only(monkeypatch):
    monkeypatch.setattr(settings, "local_collector_inbox_enabled", True)
    monkeypatch.setattr(settings, "environment", "development")
    assert collector_inbox_enabled() is True

    monkeypatch.setattr(settings, "environment", "production")
    assert collector_inbox_enabled() is False


def test_status_is_relative_and_counts_files(tmp_path, monkeypatch):
    paths = make_paths(tmp_path)
    service = CollectorInboxService(paths=paths)
    write_payload(service.paths.inbox / "pending.json", payload())
    write_payload(service.paths.processed / "done.json", payload())
    write_payload(service.paths.failed / "bad.json", payload())
    monkeypatch.setattr(settings, "environment", "development")
    monkeypatch.setattr(settings, "local_collector_inbox_enabled", True)

    status = collector_inbox_status(paths)

    assert status == {
        "enabled": True,
        "path": "data/collector_inbox",
        "pending": 1,
        "processed": 1,
        "failed": 1,
    }
    assert "Users" not in status["path"]


def test_fastapi_lifespan_runs_startup_scan(monkeypatch):
    main_module = importlib.import_module("backend.app.main")
    calls: list[str] = []

    class FakeInbox:
        def scan_once(self):
            calls.append("scan")
            return []

    monkeypatch.setattr(main_module, "collector_inbox_enabled", lambda: True)
    monkeypatch.setattr(main_module, "CollectorInboxService", FakeInbox)
    with TestClient(main_module.app):
        assert calls == ["scan"]


def test_cli_immediately_processes_pending_files(tmp_path, monkeypatch):
    paths = make_paths(tmp_path)
    write_payload(paths.inbox / "broken.json", {"invalid": True})
    monkeypatch.setattr(settings, "environment", "development")

    exit_code = collector_cli_main([
        "--inbox-dir", str(paths.inbox),
        "--processed-dir", str(paths.processed),
        "--failed-dir", str(paths.failed),
        "--report-dir", str(paths.reports),
    ])

    assert exit_code == 1
    assert (paths.failed / "broken.json").exists()
