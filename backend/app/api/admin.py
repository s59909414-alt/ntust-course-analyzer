from __future__ import annotations

import tempfile
import time
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.core.admin_security import (
    AdminSession,
    create_admin_session,
    require_admin,
    require_admin_csrf,
    verify_admin_password,
)
from backend.app.core.config import settings
from backend.app.db.models import CourseOffering, GradeRecord, ImportBatch, Semester, SyncJob
from backend.app.db.session import get_db
from backend.app.services.excel_importer import import_semester
from backend.app.services.collector_importer import (
    CollectorCredentialError,
    CollectorImportError,
    import_collector_export,
    load_collector_export,
)
from backend.app.services.collector_queue import (
    CollectorQueueNotFoundError,
    generate_collector_queue,
)
from backend.app.services.grade_sync import run_grade_sync
from backend.app.utils.semester import display_semester, parse_semester


router = APIRouter(prefix="/admin", tags=["admin"])
MAX_UPLOAD_BYTES = 25 * 1024 * 1024
MAX_COLLECTOR_UPLOAD_BYTES = 20 * 1024 * 1024
_login_failures: dict[str, list[float]] = {}


class LoginRequest(BaseModel):
    password: str


class SyncRequest(BaseModel):
    semester: str


def _job_payload(job: SyncJob) -> dict:
    return {
        "id": job.id, "status": job.status, "total": job.total, "processed": job.processed,
        "requests": job.requests, "inserted": job.inserted, "updated": job.updated,
        "skipped": job.skipped, "no_content": job.no_content,
        "failed": job.failed, "current_course": job.current_course, "errors": job.errors or [],
        "last_error": job.last_error,
        "started_at": job.started_at, "finished_at": job.finished_at,
    }


@router.post("/auth/login")
def login(payload: LoginRequest, request: Request):
    if not settings.admin_password_hash or not settings.admin_session_secret:
        raise HTTPException(503, detail="Admin authentication 尚未設定")
    client = request.client.host if request.client else "unknown"
    now = time.monotonic()
    recent = [stamp for stamp in _login_failures.get(client, []) if now - stamp < 900]
    if len(recent) >= 5:
        raise HTTPException(429, detail="登入嘗試過多，請稍後再試")
    if not verify_admin_password(payload.password, settings.admin_password_hash):
        _login_failures[client] = [*recent, now]
        raise HTTPException(401, detail="密碼不正確")
    _login_failures.pop(client, None)
    token, session = create_admin_session()
    response = JSONResponse({"authenticated": True, "csrf_token": session.csrf, "expires_at": session.expires_at})
    response.set_cookie(
        settings.admin_cookie_name,
        token,
        max_age=settings.admin_session_max_age,
        httponly=True,
        secure=settings.environment == "production",
        samesite="strict",
        path="/api/admin",
    )
    return response


@router.get("/auth/session")
def session_status(session: AdminSession = Depends(require_admin)):
    return {"authenticated": True, "csrf_token": session.csrf, "expires_at": session.expires_at}


@router.post("/auth/logout")
def logout(_session: AdminSession = Depends(require_admin_csrf)):
    response = JSONResponse({"authenticated": False})
    response.delete_cookie(settings.admin_cookie_name, path="/api/admin")
    return response


@router.get("/status")
def admin_status(_session: AdminSession = Depends(require_admin), db: Session = Depends(get_db)):
    semesters = list(db.scalars(select(Semester).order_by(Semester.code.desc())))
    latest_job = db.scalar(select(SyncJob).order_by(SyncJob.id.desc()))
    return {
        "current_semester": semesters[0].display_name if semesters else None,
        "semesters": [
            {"code": row.code, "display_name": row.display_name, "course_count": len(row.offerings), "imported_at": row.imported_at}
            for row in semesters
        ],
        "course_count": db.scalar(select(func.count(CourseOffering.id))) or 0,
        "grade_records": db.scalar(select(func.count(GradeRecord.id))) or 0,
        "last_sync_at": latest_job.finished_at if latest_job else None,
        "latest_job": _job_payload(latest_job) if latest_job else None,
        "myntust_configured": bool(
            settings.myntust_server_sync_enabled
            and settings.myntust_base_url
            and settings.myntust_grade_endpoint
        ),
    }


@router.post("/semesters/import")
def admin_import_semester(
    file: UploadFile = File(...),
    semester: str = Form(...),
    replace: bool = Form(False),
    _session: AdminSession = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    filename = Path(file.filename or "upload.xlsx").name
    if Path(filename).suffix.lower() not in {".xlsx", ".xlsm"}:
        raise HTTPException(400, detail="只支援 .xlsx 課程檔案")
    canonical = parse_semester(semester)
    temp_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(prefix="ntust_semester_", suffix=Path(filename).suffix, delete=False) as handle:
            temp_path = Path(handle.name)
            total = 0
            while chunk := file.file.read(1024 * 1024):
                total += len(chunk)
                if total > MAX_UPLOAD_BYTES:
                    raise HTTPException(413, detail="Excel 檔案不得超過 25 MB")
                handle.write(chunk)
        report = import_semester(db, temp_path, canonical, replace=replace, source_filename=filename)
        return report
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        db.add(ImportBatch(
            semester_code=canonical, source_file=filename, row_count=0, status="failed",
            errors=[str(exc)], report={"semester": display_semester(canonical), "error": str(exc)},
        ))
        db.commit()
        raise HTTPException(400, detail=str(exc)) from exc
    finally:
        file.file.close()
        if temp_path:
            temp_path.unlink(missing_ok=True)


@router.post("/grades/import/myntust-browser")
def import_myntust_browser(
    file: UploadFile = File(...),
    _session: AdminSession = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    filename = Path(file.filename or "collector.json").name
    if Path(filename).suffix.lower() != ".json":
        raise HTTPException(400, detail="只接受 NTUST GPA Collector 產生的 .json 檔案")
    try:
        content = bytearray()
        while chunk := file.file.read(1024 * 1024):
            content.extend(chunk)
            if len(content) > MAX_COLLECTOR_UPLOAD_BYTES:
                raise HTTPException(413, detail="Collector JSON 不得超過 20 MB")
        payload = load_collector_export(bytes(content))
        return import_collector_export(db, payload)
    except HTTPException:
        db.rollback()
        raise
    except CollectorCredentialError as exc:
        db.rollback()
        raise HTTPException(400, detail=str(exc)) from exc
    except CollectorImportError as exc:
        db.rollback()
        raise HTTPException(400, detail=str(exc)) from exc
    except Exception as exc:
        db.rollback()
        raise HTTPException(400, detail="Collector JSON 匯入失敗") from exc
    finally:
        file.file.close()


@router.get("/grades/collector-queue")
def collector_queue(
    semester: str,
    _session: AdminSession = Depends(require_admin),
    db: Session = Depends(get_db),
):
    try:
        return generate_collector_queue(db, semester)
    except CollectorQueueNotFoundError as exc:
        raise HTTPException(404, detail=str(exc)) from exc


@router.post("/grades/sync")
def start_sync(
    payload: SyncRequest,
    background_tasks: BackgroundTasks,
    _session: AdminSession = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    canonical = parse_semester(payload.semester)
    if not db.scalar(select(Semester).where(Semester.code == canonical)):
        raise HTTPException(404, detail="找不到指定學期")
    if not settings.myntust_server_sync_enabled:
        raise HTTPException(503, detail="直接 API 同步未啟用；請改用 Collector JSON 匯入")
    if not settings.myntust_base_url or not settings.myntust_grade_endpoint:
        raise HTTPException(503, detail="myNTUST Provider 尚未設定 API endpoint")
    job = SyncJob(status="pending", errors=[])
    db.add(job)
    db.commit()
    db.refresh(job)
    background_tasks.add_task(run_grade_sync, job.id, canonical)
    return {"job_id": job.id, **_job_payload(job)}


@router.get("/jobs/{job_id}")
def job_status(job_id: int, _session: AdminSession = Depends(require_admin), db: Session = Depends(get_db)):
    job = db.get(SyncJob, job_id)
    if not job:
        raise HTTPException(404, detail="找不到同步工作")
    return _job_payload(job)
