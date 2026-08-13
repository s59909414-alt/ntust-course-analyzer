from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    app_name: str = "NTUST Course Analyzer"
    environment: str = "development"
    database_url: str = f"sqlite:///{(ROOT_DIR / 'data' / 'app.db').as_posix()}"
    port: int = 8010
    admin_password_hash: str = ""
    admin_session_secret: str = ""
    admin_cookie_name: str = "ntust_admin_session"
    admin_session_max_age: int = 28800
    gpa_score_min: float = 2.0
    gpa_score_max: float = 4.3
    myntust_base_url: str = "https://myntust.com"
    myntust_grade_endpoint: str = "/api/grades/{course_no}/{semester}"
    myntust_request_interval: float = 1.0
    myntust_timeout: float = 15.0
    myntust_max_retries: int = 3
    myntust_min_semester: int = 1081
    myntust_server_sync_enabled: bool = False
    local_collector_inbox_enabled: bool = True
    local_collector_inbox_interval: float = 5.0
    article_search_provider: str = ""
    article_search_api_key: str = ""
    article_cache_ttl: int = 604800
    dev_demo_mode: bool = False

    model_config = SettingsConfigDict(env_file=ROOT_DIR / ".env", extra="ignore")


settings = Settings()

RANKING_WEIGHTS = {
    "gpa": 0.70,
    "recent": 0.15,
    "stability": 0.10,
    "confidence": 0.05,
}
