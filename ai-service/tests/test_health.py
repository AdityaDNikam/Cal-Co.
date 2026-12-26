import time
from unittest.mock import AsyncMock, MagicMock

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.core.security import compute_hmac_signature
from app.main import app

client = TestClient(app)


def _signed_headers(
    method: str,
    path: str,
    timestamp: int | None = None,
    secret_override: str | None = None,
) -> dict[str, str]:
    settings = get_settings()
    ts = timestamp if timestamp is not None else int(time.time())
    secret = secret_override if secret_override is not None else (settings.internal_secret or "")
    signature = compute_hmac_signature(secret=secret, timestamp=ts, method=method, path=path)
    return {
        "X-Timestamp": str(ts),
        "X-Internal-Signature": signature,
    }


def _attach_mock_dependencies(
    *,
    pg_fails: bool = False,
    qdrant_fails: bool = False,
) -> None:
    mock_conn = MagicMock()
    if pg_fails:
        mock_conn.execute = AsyncMock(side_effect=RuntimeError("pg down"))
    else:
        mock_conn.execute = AsyncMock(return_value=None)

    mock_conn_cm = MagicMock()
    mock_conn_cm.__aenter__ = AsyncMock(return_value=mock_conn)
    mock_conn_cm.__aexit__ = AsyncMock(return_value=False)

    mock_pool = MagicMock()
    mock_pool.connection = MagicMock(return_value=mock_conn_cm)

    mock_qdrant = MagicMock()
    if qdrant_fails:
        mock_qdrant.get_collections = AsyncMock(side_effect=RuntimeError("qdrant down"))
    else:
        mock_qdrant.get_collections = AsyncMock(return_value=MagicMock(collections=[]))

    app.state.pg_pool = mock_pool
    app.state.qdrant_client = mock_qdrant


def test_health_check_requires_headers() -> None:
    response = client.get("/health_check")
    assert response.status_code == 401


def test_health_check_rejects_invalid_signature() -> None:
    headers = _signed_headers("GET", "/health_check", secret_override="wrong-secret")
    response = client.get("/health_check", headers=headers)
    assert response.status_code == 401


def test_health_check_rejects_expired_timestamp() -> None:
    expired_ts = int(time.time()) - 300
    headers = _signed_headers("GET", "/health_check", timestamp=expired_ts)
    response = client.get("/health_check", headers=headers)
    assert response.status_code == 401


def test_health_check_default() -> None:
    _attach_mock_dependencies()
    headers = _signed_headers("GET", "/health_check")
    response = client.get("/health_check", headers=headers)
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["postgres"] == "ok"
    assert body["qdrant"] == "ok"
    assert body["service"] == "CalCo AI Service"
    assert body["caller"] is None
    assert body["timestamp"] is None


def test_health_check_with_query_input() -> None:
    _attach_mock_dependencies()
    headers = _signed_headers("GET", "/health_check")
    response = client.get(
        "/health_check",
        params={"caller": "calco-server", "include_details": "true"},
        headers=headers,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["postgres"] == "ok"
    assert body["qdrant"] == "ok"
    assert body["caller"] == "calco-server"
    assert body["environment"] == "development"
    assert body["timestamp"] is not None


def test_health_check_returns_503_when_postgres_fails() -> None:
    _attach_mock_dependencies(pg_fails=True)
    headers = _signed_headers("GET", "/health_check")
    response = client.get("/health_check", headers=headers)
    assert response.status_code == 503
    body = response.json()
    assert body["status"] == "degraded"
    assert body["postgres"] == "error"
    assert body["qdrant"] == "ok"


def test_health_check_returns_503_when_qdrant_fails() -> None:
    _attach_mock_dependencies(qdrant_fails=True)
    headers = _signed_headers("GET", "/health_check")
    response = client.get("/health_check", headers=headers)
    assert response.status_code == 503
    body = response.json()
    assert body["status"] == "degraded"
    assert body["postgres"] == "ok"
    assert body["qdrant"] == "error"
