from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
from dataclasses import dataclass

from fastapi import HTTPException, Request

from backend.app.core.config import settings


PBKDF2_ITERATIONS = 600_000


def hash_admin_password(password: str, iterations: int = PBKDF2_ITERATIONS) -> str:
    if len(password) < 12:
        raise ValueError("管理者密碼至少需要 12 個字元")
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, iterations)
    return "pbkdf2_sha256${}${}${}".format(
        iterations,
        base64.urlsafe_b64encode(salt).decode().rstrip("="),
        base64.urlsafe_b64encode(digest).decode().rstrip("="),
    )


def verify_admin_password(password: str, encoded: str) -> bool:
    try:
        algorithm, raw_iterations, raw_salt, raw_digest = encoded.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        salt = base64.urlsafe_b64decode(raw_salt + "=" * (-len(raw_salt) % 4))
        expected = base64.urlsafe_b64decode(raw_digest + "=" * (-len(raw_digest) % 4))
        actual = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, int(raw_iterations))
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def _encode(payload: dict) -> str:
    if not settings.admin_session_secret:
        raise HTTPException(503, detail="Admin session secret 尚未設定")
    body = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode()).decode().rstrip("=")
    signature = hmac.new(settings.admin_session_secret.encode(), body.encode(), hashlib.sha256).digest()
    return f"{body}.{base64.urlsafe_b64encode(signature).decode().rstrip('=')}"


def _decode(token: str) -> dict | None:
    try:
        body, raw_signature = token.split(".", 1)
        signature = base64.urlsafe_b64decode(raw_signature + "=" * (-len(raw_signature) % 4))
        expected = hmac.new(settings.admin_session_secret.encode(), body.encode(), hashlib.sha256).digest()
        if not hmac.compare_digest(signature, expected):
            return None
        payload = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
        return payload if payload.get("role") == "admin" and int(payload.get("exp", 0)) >= int(time.time()) else None
    except (ValueError, TypeError, json.JSONDecodeError):
        return None


@dataclass(frozen=True)
class AdminSession:
    csrf: str
    expires_at: int


def create_admin_session() -> tuple[str, AdminSession]:
    session = AdminSession(csrf=secrets.token_urlsafe(24), expires_at=int(time.time()) + settings.admin_session_max_age)
    return _encode({"role": "admin", "csrf": session.csrf, "exp": session.expires_at}), session


def require_admin(request: Request) -> AdminSession:
    token = request.cookies.get(settings.admin_cookie_name, "")
    payload = _decode(token) if token and settings.admin_session_secret else None
    if not payload:
        raise HTTPException(401, detail="需要管理者登入")
    return AdminSession(csrf=str(payload["csrf"]), expires_at=int(payload["exp"]))


def require_admin_csrf(request: Request) -> AdminSession:
    session = require_admin(request)
    provided = request.headers.get("X-CSRF-Token", "")
    if not provided or not hmac.compare_digest(provided, session.csrf):
        raise HTTPException(403, detail="CSRF 驗證失敗")
    origin = request.headers.get("origin")
    if origin:
        expected = f"{request.url.scheme}://{request.url.netloc}"
        allowed_dev = settings.environment == "development" and origin in {"http://localhost:5173", "http://127.0.0.1:5173"}
        if origin != expected and not allowed_dev:
            raise HTTPException(403, detail="不允許的請求來源")
    return session

