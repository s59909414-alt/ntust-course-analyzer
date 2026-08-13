from fastapi import APIRouter

from backend.app.core.config import RANKING_WEIGHTS, settings
from backend.app.services.article_service import FORUMS
from backend.app.services.collector_inbox import collector_inbox_status


router = APIRouter(tags=["settings"])


@router.get("/settings/status")
def settings_status():
    status = {
        "database": "正常",
        "myntust_provider": "已設定" if settings.myntust_base_url and settings.myntust_grade_endpoint else "未設定",
        "article_provider": settings.article_search_provider or "Fallback",
        "ranking_weights": RANKING_WEIGHTS,
        "dcard_forums": FORUMS,
    }
    if settings.environment.casefold() == "development":
        status["local_collector_inbox"] = collector_inbox_status()
    return status
