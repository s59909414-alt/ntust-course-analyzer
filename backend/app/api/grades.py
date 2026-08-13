from fastapi import APIRouter, Depends, HTTPException, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.core.config import ROOT_DIR
from backend.app.core.admin_security import AdminSession, require_admin_csrf
from backend.app.db.models import GradeRecord
from backend.app.db.session import get_db
from backend.app.services.grade_importer import import_grade_file


router = APIRouter(prefix="/grades", tags=["grades"])


@router.get("/status")
def grade_status(db: Session = Depends(get_db)):
    total = db.scalar(select(func.count(GradeRecord.id))) or 0
    courses = db.scalar(select(func.count(func.distinct(GradeRecord.normalized_course_name)))) or 0
    teachers = db.scalar(select(func.count(func.distinct(GradeRecord.teacher_key)))) or 0
    latest = db.scalar(select(func.max(GradeRecord.semester)))
    return {"total_records": total, "course_count": courses, "teacher_count": teachers, "latest_semester": latest}


@router.post("/import")
async def grade_import(
    file: UploadFile,
    _session: AdminSession = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    suffix = ".csv" if file.filename and file.filename.lower().endswith(".csv") else ".json" if file.filename and file.filename.lower().endswith(".json") else None
    if suffix is None:
        raise HTTPException(400, detail="GPA 匯入只支援 CSV 或 JSON")
    upload_dir = ROOT_DIR / "data" / "imports"
    upload_dir.mkdir(parents=True, exist_ok=True)
    path = upload_dir / (file.filename or f"grades{suffix}")
    path.write_bytes(await file.read())
    try:
        return import_grade_file(db, path)
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc)) from exc


@router.post("/sync")
def sync_grades(_session: AdminSession = Depends(require_admin_csrf)):
    raise HTTPException(503, detail="myNTUST Provider 尚未設定")
