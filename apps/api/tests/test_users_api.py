"""User provisioning and /me endpoint tests."""

from datetime import UTC, datetime, timedelta

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.modules.auth.verifier import clear_verifier_cache
from app.modules.users.models import User
from tests.conftest import build_api_client, make_test_engine

SECRET = "test-secret-that-is-long-enough-for-hs256"


def _token(subject: str, expires_in: int = 300, email: str | None = None) -> str:
    payload: dict[str, object] = {
        "sub": subject,
        "aud": "authenticated",
        "exp": datetime.now(UTC) + timedelta(seconds=expires_in),
    }
    if email:
        payload["email"] = email
    return jwt.encode(payload, SECRET, algorithm="HS256")


@pytest.fixture(autouse=True)
def _clear_cache() -> None:
    clear_verifier_cache()


def test_unauthenticated_me_is_rejected(settings: Settings) -> None:
    engine = make_test_engine()
    with build_api_client(engine, settings) as client:
        response = client.get("/api/v1/me")
    engine.dispose()
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "not_authenticated"


def test_invalid_jwt_is_rejected() -> None:
    settings = Settings(_env_file=None, app_env="test", supabase_jwt_secret=SECRET)
    engine = make_test_engine()
    with build_api_client(engine, settings) as client:
        response = client.get("/api/v1/me", headers={"Authorization": "Bearer not-a-jwt"})
    engine.dispose()
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "invalid_token"


def test_expired_jwt_is_rejected() -> None:
    settings = Settings(_env_file=None, app_env="test", supabase_jwt_secret=SECRET)
    engine = make_test_engine()
    with build_api_client(engine, settings) as client:
        response = client.get(
            "/api/v1/me",
            headers={"Authorization": f"Bearer {_token('user-expired', expires_in=-10)}"},
        )
    engine.dispose()
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "token_expired"


def test_first_request_provisions_user_from_verified_token() -> None:
    settings = Settings(_env_file=None, app_env="test", supabase_jwt_secret=SECRET)
    engine = make_test_engine()
    with build_api_client(engine, settings) as client:
        response = client.get(
            "/api/v1/me",
            headers={"Authorization": f"Bearer {_token('sub-1', email='asha@example.com')}"},
        )
    assert response.status_code == 200
    body = response.json()
    assert body["display_name"] == "asha"
    assert body["id"]

    with Session(engine) as session:
        users = session.scalars(select(User).where(User.auth_subject == "sub-1")).all()
        assert len(users) == 1
        assert users[0].id.hex == body["id"].replace("-", "")
    engine.dispose()


def test_repeated_requests_reuse_same_user() -> None:
    settings = Settings(_env_file=None, app_env="test", supabase_jwt_secret=SECRET)
    engine = make_test_engine()
    headers = {"Authorization": f"Bearer {_token('sub-repeat')}"}
    with build_api_client(engine, settings) as client:
        first = client.get("/api/v1/me", headers=headers)
        second = client.get("/api/v1/me", headers=headers)
        other = client.get(
            "/api/v1/me",
            headers={"Authorization": f"Bearer {_token('sub-other')}"},
        )
    assert first.status_code == 200
    assert second.status_code == 200
    assert first.json()["id"] == second.json()["id"]
    assert other.json()["id"] != first.json()["id"]

    with Session(engine) as session:
        count = session.scalar(select(func.count()).select_from(User))
        assert count == 2
    engine.dispose()


def test_provisioning_is_idempotent_for_same_subject(api_client: TestClient) -> None:
    first = api_client.get("/api/v1/me", headers={"X-Dev-Auth-Subject": "same-subject"})
    second = api_client.get("/api/v1/me", headers={"X-Dev-Auth-Subject": "same-subject"})

    assert first.status_code == 200
    assert second.status_code == 200
    assert first.json()["id"] == second.json()["id"]


def test_update_display_name(api_client: TestClient) -> None:
    headers = {"X-Dev-Auth-Subject": "profile-user"}
    response = api_client.patch(
        "/api/v1/me", json={"display_name": "  Asha Rao  "}, headers=headers
    )
    assert response.status_code == 200
    assert response.json()["display_name"] == "Asha Rao"

    blank = api_client.patch("/api/v1/me", json={"display_name": "   "}, headers=headers)
    assert blank.status_code == 422


def test_dev_header_identity_does_not_use_client_supplied_user_id(api_client: TestClient) -> None:
    """Only the verified auth subject decides identity, never a body/query user id."""
    response = api_client.post(
        "/api/v1/groups",
        json={"name": "Crew", "user_id": "00000000-0000-0000-0000-000000000000"},
        headers={"X-Dev-Auth-Subject": "creator-sub"},
    )
    assert response.status_code == 201
    creator = api_client.get("/api/v1/me", headers={"X-Dev-Auth-Subject": "creator-sub"}).json()
    assert response.json()["owner_id"] == creator["id"]


def test_login_notice_only_once_per_fresh_password_session(monkeypatch, engine):
    from uuid import uuid4
    from app.modules.auth import notifications

    calls = []
    monkeypatch.setattr(
        notifications, "send_notice", lambda settings, email, when: calls.append(email)
    )
    settings = Settings(
        _env_file=None,
        app_env="test",
        supabase_jwt_secret=SECRET,
        smtp_host="mock.invalid",
        smtp_from="test@example.invalid",
    )
    now = int(datetime.now(UTC).timestamp())
    claims = {
        "sub": "abc",
        "email": "member@example.invalid",
        "exp": now + 300,
        "aud": "authenticated",
        "session_id": str(uuid4()),
    }
    with build_api_client(engine, settings) as client:
        for method, stamp in [
            ("recovery", now),
            ("password", now - 600),
            ("password", now),
            ("password", now),
        ]:
            token = jwt.encode(
                {**claims, "amr": [{"method": method, "timestamp": stamp}]},
                SECRET,
                algorithm="HS256",
            )
            assert (
                client.get("/api/v1/me", headers={"Authorization": "Bearer " + token}).status_code
                == 200
            )
            if method != "password" or stamp != now:
                assert not calls
    assert calls == ["member@example.invalid"]
