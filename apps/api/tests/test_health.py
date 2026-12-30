"""Health and readiness endpoint tests."""

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.exc import OperationalError

from app.main import create_app


def _client() -> TestClient:
    return TestClient(create_app())


def test_health_returns_service_info() -> None:
    response = _client().get("/api/v1/health")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "Covo API"
    assert body["version"] == "0.1.0"
    assert body["environment"] == "test"


def test_response_has_request_id_header() -> None:
    response = _client().get("/api/v1/health", headers={"X-Request-ID": "test-request-id"})

    assert response.headers["X-Request-ID"] == "test-request-id"


def test_unknown_route_returns_structured_error() -> None:
    response = _client().get("/api/v1/does-not-exist")

    assert response.status_code == 404
    error = response.json()["error"]
    assert error["code"] == "not_found"
    assert error["request_id"]


def test_readiness_ok_when_database_responds(monkeypatch) -> None:
    sqlite_engine = create_engine("sqlite+pysqlite:///:memory:")

    def fake_engine():
        return sqlite_engine

    import app.api.v1.health as health_module

    monkeypatch.setattr(health_module, "get_engine", fake_engine)
    response = _client().get("/api/v1/health/ready")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "checks": {"database": "ok"}}


def test_readiness_unavailable_when_database_fails(monkeypatch) -> None:
    def failing_engine():
        raise OperationalError("SELECT 1", {}, Exception("connection refused"))

    import app.api.v1.health as health_module

    monkeypatch.setattr(health_module, "get_engine", failing_engine)
    response = _client().get("/api/v1/health/ready")

    assert response.status_code == 503
    assert response.json() == {"status": "unavailable", "checks": {"database": "unavailable"}}
    assert "connection refused" not in response.text
