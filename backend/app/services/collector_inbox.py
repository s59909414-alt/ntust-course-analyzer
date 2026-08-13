from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import shutil
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

from sqlalchemy.orm import Session

from backend.app.core.config import ROOT_DIR, settings
from backend.app.db.session import SessionLocal
from backend.app.services.collector_importer import (
    CollectorCredentialError,
    CollectorImportError,
    import_collector_export,
    load_collector_export,
)


logger = logging.getLogger(__name__)
MAX_COLLECTOR_BYTES = 20 * 1024 * 1024
READY_AFTER_SECONDS = 2.0
SUCCESS_STATUSES = {"success", "already_imported"}


@dataclass(frozen=True)
class CollectorInboxPaths:
    inbox: Path = ROOT_DIR / "data" / "collector_inbox"
    processed: Path = ROOT_DIR / "data" / "collector_processed"
    failed: Path = ROOT_DIR / "data" / "collector_failed"
    reports: Path = ROOT_DIR / "data" / "import_reports"


def collector_inbox_enabled() -> bool:
    """Return true only for the explicitly enabled development workflow."""
    return settings.environment.casefold() == "development" and settings.local_collector_inbox_enabled


def ensure_collector_inbox_directories(paths: CollectorInboxPaths | None = None) -> CollectorInboxPaths:
    resolved = paths or CollectorInboxPaths()
    for directory in (resolved.inbox, resolved.processed, resolved.failed, resolved.reports):
        directory.mkdir(parents=True, exist_ok=True)
    return resolved


def _json_files(directory: Path) -> list[Path]:
    if not directory.exists():
        return []
    return sorted(
        (path for path in directory.iterdir() if path.is_file() and path.suffix.casefold() == ".json"),
        key=lambda path: path.name.casefold(),
    )


def collector_inbox_status(paths: CollectorInboxPaths | None = None) -> dict[str, Any]:
    resolved = ensure_collector_inbox_directories(paths)
    return {
        "enabled": collector_inbox_enabled(),
        "path": "data/collector_inbox",
        "pending": len(_json_files(resolved.inbox)),
        "processed": len(_json_files(resolved.processed)),
        "failed": len(_json_files(resolved.failed)),
    }


class CollectorInboxService:
    def __init__(
        self,
        *,
        paths: CollectorInboxPaths | None = None,
        session_factory: Callable[[], Session] = SessionLocal,
        ready_after_seconds: float = READY_AFTER_SECONDS,
    ) -> None:
        self.paths = ensure_collector_inbox_directories(paths)
        self.session_factory = session_factory
        self.ready_after_seconds = ready_after_seconds
        self._observations: dict[Path, tuple[int, int]] = {}

    def _ready_files(self, *, force: bool = False) -> list[Path]:
        now = datetime.now(timezone.utc).timestamp()
        pending = _json_files(self.paths.inbox)
        pending_set = set(pending)
        self._observations = {
            path: fingerprint for path, fingerprint in self._observations.items() if path in pending_set
        }
        ready: list[Path] = []
        for path in pending:
            stat = path.stat()
            fingerprint = (stat.st_size, stat.st_mtime_ns)
            previously_stable = self._observations.get(path) == fingerprint
            old_enough = now - stat.st_mtime >= self.ready_after_seconds
            self._observations[path] = fingerprint
            if force or previously_stable or old_enough:
                ready.append(path)
        return ready

    def _existing_hash_status(self, content_sha256: str) -> str | None:
        for report_path in reversed(_json_files(self.paths.reports)):
            try:
                report = json.loads(report_path.read_text(encoding="utf-8"))
            except (OSError, UnicodeDecodeError, json.JSONDecodeError):
                continue
            if report.get("content_sha256") == content_sha256:
                status = report.get("status")
                return status if isinstance(status, str) else None
        return None

    def _report_path(self) -> Path:
        stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        candidate = self.paths.reports / f"collector-{stamp}.json"
        sequence = 2
        while candidate.exists():
            candidate = self.paths.reports / f"collector-{stamp}-{sequence}.json"
            sequence += 1
        return candidate

    def _write_report(
        self,
        *,
        source_file: str,
        content_sha256: str,
        status: str,
        report: dict[str, Any],
        errors: list[str],
    ) -> Path:
        report_path = self._report_path()
        payload = {
            "source_file": Path(source_file).name,
            "processed_at": datetime.now(timezone.utc).isoformat(),
            "content_sha256": content_sha256,
            "status": status,
            "report": report,
            "errors": errors[:100],
        }
        report_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        return report_path

    @staticmethod
    def _destination(directory: Path, source: Path) -> Path:
        candidate = directory / source.name
        sequence = 2
        while candidate.exists():
            candidate = directory / f"{source.stem}-{sequence}{source.suffix}"
            sequence += 1
        return candidate

    def _move(self, source: Path, directory: Path) -> Path:
        destination = self._destination(directory, source)
        shutil.move(str(source), str(destination))
        self._observations.pop(source, None)
        return destination

    def _archive(self, source: Path, directory: Path) -> Path | None:
        try:
            return self._move(source, directory)
        except OSError:
            logger.exception("[Collector Inbox] Could not archive: %s", source.name)
            return None

    def process_file(self, path: Path) -> dict[str, Any]:
        source_name = path.name
        content_sha256 = ""
        try:
            if path.stat().st_size > MAX_COLLECTOR_BYTES:
                raise CollectorImportError("Collector JSON exceeds the 20 MB limit")
            content = path.read_bytes()
            content_sha256 = hashlib.sha256(content).hexdigest()
            previous_status = self._existing_hash_status(content_sha256)
            if previous_status in SUCCESS_STATUSES:
                report = {
                    "records_received": 0,
                    "records_valid": 0,
                    "inserted": 0,
                    "updated": 0,
                    "skipped": 0,
                    "invalid": 0,
                    "courses_matched": 0,
                    "courses_unmatched": 0,
                }
                self._write_report(
                    source_file=source_name,
                    content_sha256=content_sha256,
                    status="already_imported",
                    report=report,
                    errors=[],
                )
                destination = self._archive(path, self.paths.processed)
                logger.info("[Collector Inbox] Already imported: %s", source_name)
                return {
                    "status": "already_imported",
                    "source_file": source_name,
                    "destination": str(destination) if destination else None,
                    **report,
                }
            if previous_status == "failed":
                destination = self._archive(path, self.paths.failed)
                logger.info("[Collector Inbox] Previously failed: %s", source_name)
                return {
                    "status": "failed",
                    "source_file": source_name,
                    "destination": str(destination) if destination else None,
                }

            payload = load_collector_export(content)
            with self.session_factory() as db:
                try:
                    report = import_collector_export(db, payload)
                except Exception:
                    db.rollback()
                    raise
            self._write_report(
                source_file=source_name,
                content_sha256=content_sha256,
                status="success",
                report=report,
                errors=list(report.get("errors", [])),
            )
            destination = self._archive(path, self.paths.processed)
            logger.info(
                "[Collector Inbox] Imported: %s (inserted=%s updated=%s skipped=%s invalid=%s)",
                source_name,
                report["inserted"],
                report["updated"],
                report["skipped"],
                report["invalid"],
            )
            return {
                "status": "success",
                "source_file": source_name,
                "destination": str(destination) if destination else None,
                **report,
            }
        except (CollectorCredentialError, CollectorImportError) as exc:
            error = str(exc)
        except Exception:
            logger.exception("[Collector Inbox] Unexpected import failure: %s", source_name)
            error = "Unexpected Collector import failure"

        if not content_sha256:
            try:
                content_sha256 = hashlib.sha256(path.read_bytes()).hexdigest()
            except OSError:
                content_sha256 = "unavailable"
        self._write_report(
            source_file=source_name,
            content_sha256=content_sha256,
            status="failed",
            report={},
            errors=[error],
        )
        destination = self._archive(path, self.paths.failed)
        logger.warning("[Collector Inbox] Failed: %s (%s)", source_name, error)
        return {
            "status": "failed",
            "source_file": source_name,
            "destination": str(destination) if destination else None,
            "errors": [error],
        }

    def scan_once(self, *, force: bool = False) -> list[dict[str, Any]]:
        return [self.process_file(path) for path in self._ready_files(force=force)]


async def run_collector_inbox_watcher(
    service: CollectorInboxService | None = None,
    *,
    scan_on_start: bool = True,
) -> None:
    inbox = service or CollectorInboxService()
    interval = max(float(settings.local_collector_inbox_interval), 0.5)
    logger.info(
        "[Collector Inbox] Watching data/collector_inbox every %.1f seconds",
        interval,
    )
    first_scan = scan_on_start
    while True:
        if not first_scan:
            await asyncio.sleep(interval)
        first_scan = False
        try:
            await asyncio.to_thread(inbox.scan_once)
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("[Collector Inbox] Scan failed")
