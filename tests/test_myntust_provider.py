import asyncio
import json

import httpx
import pytest

from backend.app.core.config import settings
from backend.app.providers.grades.myntust import (
    MyNTUSTAccessDenied,
    MyNTUSTGradeProvider,
    MyNTUSTResponseError,
    parse_myntust_grade_response,
)


def payload(**overrides):
    value = {
        "course_no": "ECG003301",
        "semester": "1142",
        "course_name": "台灣電資產業論壇與工程倫理",
        "GPA": 3.62,
        "total": 186,
        "grades": json.dumps({"A+": 50, "A": 40, "X": 2, "future": 7}),
        "like_cnt": 4,
        "dislike_cnt": 1,
    }
    value.update(overrides)
    return value


def run(coro):
    return asyncio.run(coro)


def provider_for(handler, monkeypatch, *, retries=3, sleep=None):
    monkeypatch.setattr(settings, "myntust_request_interval", 0.0)
    monkeypatch.setattr(settings, "myntust_max_retries", retries)
    client = httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="https://myntust.com/")
    return MyNTUSTGradeProvider(client=client, sleep=sleep or (lambda _delay: asyncio.sleep(0)), jitter=lambda *_: 0), client


def test_parser_decodes_string_and_preserves_unknown_keys():
    result = parse_myntust_grade_response(payload(extra_field="kept"), "https://example.test/grade")
    assert result.course_code == "ECG003301"
    assert result.semester == "1142"
    assert result.gpa == 3.62 and result.total == 186
    assert result.grades["X"] == 2 and result.grades["future"] == 7
    assert result.raw_data["extra_field"] == "kept"


def test_parser_tolerates_malformed_or_missing_grade_fields():
    malformed = parse_myntust_grade_response(payload(grades="not-json", GPA=None, total=""), "test")
    assert malformed.grades == {}
    assert malformed.gpa is None and malformed.total is None
    assert malformed.warnings


def test_provider_handles_204_as_normal_no_content(monkeypatch):
    provider, client = provider_for(lambda _request: httpx.Response(204), monkeypatch)
    try:
        assert run(provider.fetch_grade("ECG003301", "1142")) is None
    finally:
        run(client.aclose())


def test_provider_retries_429_and_respects_retry_after(monkeypatch):
    calls = 0
    delays = []

    def handler(_request):
        nonlocal calls
        calls += 1
        if calls == 1:
            return httpx.Response(429, headers={"Retry-After": "2"})
        return httpx.Response(200, json=payload())

    async def capture_sleep(delay):
        delays.append(delay)

    provider, client = provider_for(handler, monkeypatch, retries=1, sleep=capture_sleep)
    try:
        result = run(provider.fetch_grade("ECG003301", "1142"))
        assert result and result.gpa == 3.62
        assert calls == 2 and delays == [2.0]
    finally:
        run(client.aclose())


def test_provider_retries_5xx(monkeypatch):
    calls = 0

    def handler(_request):
        nonlocal calls
        calls += 1
        return httpx.Response(503) if calls == 1 else httpx.Response(200, json=payload())

    provider, client = provider_for(handler, monkeypatch, retries=1)
    try:
        assert run(provider.fetch_grade("ECG003301", "1142")).gpa == 3.62
        assert calls == 2
    finally:
        run(client.aclose())


def test_provider_rejects_invalid_json(monkeypatch):
    provider, client = provider_for(
        lambda _request: httpx.Response(200, text="not json", headers={"content-type": "application/json"}),
        monkeypatch,
    )
    try:
        with pytest.raises(MyNTUSTResponseError):
            run(provider.fetch_grade("ECG003301", "1142"))
    finally:
        run(client.aclose())


def test_provider_treats_401_and_403_as_fatal(monkeypatch):
    for status in (401, 403):
        provider, client = provider_for(lambda _request, status=status: httpx.Response(status), monkeypatch)
        try:
            with pytest.raises(MyNTUSTAccessDenied):
                run(provider.fetch_grade("ECG003301", "1142"))
        finally:
            run(client.aclose())
