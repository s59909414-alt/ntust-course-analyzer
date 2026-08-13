import asyncio
from contextlib import asynccontextmanager, suppress
from pathlib import Path

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from backend.app.api import admin, courses, grades, settings
from backend.app.core.config import ROOT_DIR, settings as app_settings
from backend.app.core.logging import configure_logging
from backend.app.db.session import get_db
from backend.app.services.collector_inbox import (
    CollectorInboxService,
    collector_inbox_enabled,
    run_collector_inbox_watcher,
)


configure_logging()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    watcher_task: asyncio.Task[None] | None = None
    if collector_inbox_enabled():
        inbox = CollectorInboxService()
        await asyncio.to_thread(inbox.scan_once)
        watcher_task = asyncio.create_task(
            run_collector_inbox_watcher(inbox, scan_on_start=False),
            name="collector-inbox-watcher",
        )
    try:
        yield
    finally:
        if watcher_task:
            watcher_task.cancel()
            with suppress(asyncio.CancelledError):
                await watcher_task


app = FastAPI(title="NTUST Course Analyzer", version="1.0.0", lifespan=lifespan)
if app_settings.environment == "development":
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://127.0.0.1:5173", "http://localhost:5173"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )


@app.get("/api/health", tags=["system"])
def health():
    return {"status": "ok", "app": "NTUST Course Analyzer"}


@app.get("/api/health/database", tags=["system"])
def database_health(db=Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok"}


app.include_router(courses.router, prefix="/api")
app.include_router(grades.router, prefix="/api")
app.include_router(settings.router, prefix="/api")
app.include_router(admin.router, prefix="/api")


@app.exception_handler(ValueError)
async def value_error_handler(_request: Request, exc: ValueError):
    return JSONResponse(status_code=400, content={"detail": str(exc), "code": "INVALID_INPUT"})


dist_dir = ROOT_DIR / "frontend" / "dist"
if dist_dir.exists():
    assets_dir = dist_dir / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def frontend_fallback(full_path: str):
        target = dist_dir / full_path
        if target.is_file() and dist_dir in target.resolve().parents:
            return FileResponse(target)
        return FileResponse(dist_dir / "index.html")
