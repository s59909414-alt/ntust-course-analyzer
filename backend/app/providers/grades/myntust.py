from __future__ import annotations

import asyncio
import json
import random
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from typing import Any, Awaitable, Callable

import httpx

from backend.app.core.config import settings
from backend.app.providers.grades.base import GradeProvider
from backend.app.utils.normalization import normalize_course_code
from backend.app.utils.semester import parse_semester


class MyNTUSTAccessDenied(RuntimeError):
    pass


class MyNTUSTResponseError(RuntimeError):
    pass


@dataclass(frozen=True)
class GradeProviderResult:
    course_code: str
    semester: str
    course_name: str
    gpa: float | None
    total: int | None
    grades: dict[str, int | None]
    like_count: int | None
    dislike_count: int | None
    source_reference: str
    raw_data: dict[str, Any]
    warnings: tuple[str, ...] = field(default_factory=tuple)


def _optional_float(value: Any) -> float | None:
    if value in (None, ""):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _optional_int(value: Any) -> int | None:
    if value in (None, ""):
        return None
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return None


def parse_myntust_grade_response(payload: Any, source_reference: str) -> GradeProviderResult:
    if not isinstance(payload, dict):
        raise MyNTUSTResponseError("myNTUST response 必須是 JSON object")
    warnings: list[str] = []
    raw_grades = payload.get("grades")
    if isinstance(raw_grades, dict):
        decoded_grades = raw_grades
    elif isinstance(raw_grades, str):
        try:
            decoded_grades = json.loads(raw_grades)
            if not isinstance(decoded_grades, dict):
                decoded_grades = {}
                warnings.append("grades JSON 不是 object")
        except (json.JSONDecodeError, TypeError):
            decoded_grades = {}
            warnings.append("grades JSON string 無法解析")
    elif raw_grades is None:
        decoded_grades = {}
    else:
        decoded_grades = {}
        warnings.append("grades 欄位格式不支援")
    grades = {str(key): _optional_int(value) for key, value in decoded_grades.items()}
    course_code = normalize_course_code(payload.get("course_no"))
    if not course_code:
        raise MyNTUSTResponseError("myNTUST response 缺少 course_no")
    try:
        semester = parse_semester(payload.get("semester"))
    except ValueError as exc:
        raise MyNTUSTResponseError("myNTUST response semester 格式不正確") from exc
    return GradeProviderResult(
        course_code=course_code,
        semester=semester,
        course_name=str(payload.get("course_name") or "").strip(),
        gpa=_optional_float(payload.get("GPA")),
        total=_optional_int(payload.get("total")),
        grades=grades,
        like_count=_optional_int(payload.get("like_cnt")),
        dislike_count=_optional_int(payload.get("dislike_cnt")),
        source_reference=source_reference,
        raw_data={**payload, "parse_warnings": warnings},
        warnings=tuple(warnings),
    )


def _retry_after_seconds(value: str | None) -> float | None:
    if not value:
        return None
    try:
        return max(0.0, float(value))
    except ValueError:
        try:
            parsed = parsedate_to_datetime(value)
            return max(0.0, (parsed - datetime.now(timezone.utc)).total_seconds())
        except (TypeError, ValueError):
            return None


class MyNTUSTGradeProvider(GradeProvider):
    def __init__(
        self,
        client: httpx.AsyncClient | None = None,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
        jitter: Callable[[float, float], float] = random.uniform,
    ) -> None:
        self.configured = bool(settings.myntust_base_url and settings.myntust_grade_endpoint)
        self._client = client
        self._owns_client = client is None
        self._sleep = sleep
        self._jitter = jitter
        self._last_request_at = 0.0

    async def __aenter__(self):
        await self._get_client()
        return self

    async def __aexit__(self, *_args):
        await self.close()

    async def _get_client(self) -> httpx.AsyncClient:
        if self._client is None:
            self._client = httpx.AsyncClient(
                base_url=settings.myntust_base_url.rstrip("/") + "/",
                timeout=httpx.Timeout(settings.myntust_timeout),
                headers={"User-Agent": "NTUST-Course-Analyzer/1.0", "Accept": "application/json"},
                follow_redirects=False,
            )
        return self._client

    async def close(self) -> None:
        if self._client is not None and self._owns_client:
            await self._client.aclose()
            self._client = None

    async def _rate_limit(self) -> None:
        remaining = settings.myntust_request_interval - (time.monotonic() - self._last_request_at)
        if remaining > 0:
            await self._sleep(remaining)

    async def fetch_grade(self, course_no: str, semester: str | int) -> GradeProviderResult | None:
        if not self.configured:
            raise RuntimeError("myNTUST Provider 尚未設定")
        course_code = normalize_course_code(course_no)
        canonical_semester = parse_semester(semester)
        endpoint = settings.myntust_grade_endpoint.format(course_no=course_code, semester=canonical_semester).lstrip("/")
        client = await self._get_client()
        for attempt in range(settings.myntust_max_retries + 1):
            await self._rate_limit()
            try:
                response = await client.get(endpoint)
                self._last_request_at = time.monotonic()
            except (httpx.TimeoutException, httpx.NetworkError) as exc:
                if attempt >= settings.myntust_max_retries:
                    raise MyNTUSTResponseError(f"myNTUST request 失敗：{type(exc).__name__}") from exc
                await self._sleep((2**attempt) + self._jitter(0, 0.25))
                continue
            if response.status_code in {204, 404}:
                return None
            if response.status_code in {401, 403}:
                raise MyNTUSTAccessDenied(
                    f"myNTUST HTTP {response.status_code}: access denied / authentication required"
                )
            if response.status_code == 429 or 500 <= response.status_code < 600:
                if attempt >= settings.myntust_max_retries:
                    raise MyNTUSTResponseError(f"myNTUST HTTP {response.status_code}")
                delay = _retry_after_seconds(response.headers.get("Retry-After"))
                await self._sleep(delay if delay is not None else (2**attempt) + self._jitter(0, 0.25))
                continue
            if response.status_code >= 400:
                raise MyNTUSTResponseError(f"myNTUST HTTP {response.status_code}")
            try:
                payload = response.json()
            except (ValueError, json.JSONDecodeError) as exc:
                raise MyNTUSTResponseError("myNTUST 回傳無效 JSON") from exc
            return parse_myntust_grade_response(payload, str(response.request.url))
        return None

    async def fetch_history(self, course_no: str, semesters: list[int | str]) -> list[GradeProviderResult]:
        results: list[GradeProviderResult] = []
        for semester in semesters:
            result = await self.fetch_grade(course_no, semester)
            if result is not None:
                results.append(result)
        return results

    async def search(self, course_name: str, instructors: list[str]) -> list[dict]:
        return []
