"""Auth dependency tests (dev mode and Supabase JWT verification)."""

import base64
import json
import threading
from datetime import UTC, datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Annotated

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api.deps import get_auth_identity
from app.core.config import Settings, get_settings
from app.core.errors import register_exception_handlers
from app.modules.auth.identity import AuthIdentity
from app.modules.auth.verifier import clear_verifier_cache

SECRET = "test-secret-that-is-long-enough-for-hs256"


def _make_client(settings: Settings) -> TestClient:
    app = FastAPI()
    register_exception_handlers(app)

    @app.get("/whoami")
    def whoami(identity: Annotated[AuthIdentity, Depends(get_auth_identity)]) -> dict[str, str]:
        return {"subject": identity.subject, "method": identity.method}

    app.dependency_overrides[get_settings] = lambda: settings
    return TestClient(app)


def _token(subject: str = "supabase-user-1", expires_in: int = 300, audience: str = "authenticated") -> str:
    payload = {
        "sub": subject,
        "aud": audience,
        "exp": datetime.now(UTC) + timedelta(seconds=expires_in),
    }
    return jwt.encode(payload, SECRET, algorithm="HS256")


@pytest.fixture(autouse=True)
def _clear_verifier_cache() -> None:
    clear_verifier_cache()


def test_missing_token_is_rejected(settings: Settings) -> None:
    response = _make_client(settings).get("/whoami")

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "not_authenticated"


def test_unconfigured_verifier_returns_503(settings: Settings) -> None:
    response = _make_client(settings).get(
        "/whoami", headers={"Authorization": f"Bearer {_token()}"}
    )

    assert response.status_code == 503
    assert response.json()["error"]["code"] == "auth_not_configured"


def test_valid_hs256_token_is_accepted() -> None:
    settings = Settings(_env_file=None, app_env="test", supabase_jwt_secret=SECRET)
    response = _make_client(settings).get(
        "/whoami", headers={"Authorization": f"Bearer {_token('user-42')}"}
    )

    assert response.status_code == 200
    assert response.json() == {"subject": "user-42", "method": "supabase_jwt"}


def test_expired_token_is_rejected() -> None:
    settings = Settings(_env_file=None, app_env="test", supabase_jwt_secret=SECRET)
    response = _make_client(settings).get(
        "/whoami", headers={"Authorization": f"Bearer {_token(expires_in=-10)}"}
    )

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "token_expired"


def test_token_with_wrong_audience_is_rejected() -> None:
    settings = Settings(_env_file=None, app_env="test", supabase_jwt_secret=SECRET)
    response = _make_client(settings).get(
        "/whoami", headers={"Authorization": f"Bearer {_token(audience='other')}"}
    )

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "invalid_token"


def test_token_signed_with_wrong_secret_is_rejected() -> None:
    settings = Settings(
        _env_file=None, app_env="test", supabase_jwt_secret="a-different-secret-value-1234567890"
    )
    response = _make_client(settings).get(
        "/whoami", headers={"Authorization": f"Bearer {_token()}"}
    )

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "invalid_token"


def test_dev_mode_uses_header_subject(dev_settings: Settings) -> None:
    response = _make_client(dev_settings).get(
        "/whoami", headers={"X-Dev-Auth-Subject": "local-dev-user"}
    )

    assert response.status_code == 200
    assert response.json() == {"subject": "local-dev-user", "method": "dev_header"}


def test_dev_mode_defaults_to_dev_user(dev_settings: Settings) -> None:
    response = _make_client(dev_settings).get("/whoami")

    assert response.status_code == 200
    assert response.json() == {"subject": "dev-user", "method": "dev_header"}


def test_dev_mode_is_forbidden_outside_development() -> None:
    with pytest.raises(ValidationError):
        Settings(_env_file=None, app_env="production", auth_dev_mode=True)


def test_dev_header_is_ignored_once_supabase_is_configured() -> None:
    settings = Settings(
        _env_file=None, app_env="test", auth_dev_mode=True, supabase_jwt_secret=SECRET
    )
    client = _make_client(settings)

    header_only = client.get("/whoami", headers={"X-Dev-Auth-Subject": "demo@covo.local"})
    assert header_only.status_code == 401
    assert header_only.json()["error"]["code"] == "not_authenticated"

    real_token = client.get(
        "/whoami", headers={"Authorization": f"Bearer {_token('real-user')}"}
    )
    assert real_token.status_code == 200
    assert real_token.json() == {"subject": "real-user", "method": "supabase_jwt"}


def test_dev_header_is_ignored_once_supabase_url_is_configured() -> None:
    settings = Settings(
        _env_file=None,
        app_env="test",
        auth_dev_mode=True,
        supabase_url="https://example.supabase.co",
    )
    response = _make_client(settings).get(
        "/whoami", headers={"X-Dev-Auth-Subject": "demo@covo.local"}
    )

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "not_authenticated"


def _b64url_uint(value: int) -> str:
    return base64.urlsafe_b64encode(value.to_bytes(32, "big")).rstrip(b"=").decode()


def test_valid_es256_token_is_accepted_via_jwks() -> None:
    private_key = ec.generate_private_key(ec.SECP256R1())
    numbers = private_key.public_key().public_numbers()
    kid = "test-jwks-key"
    jwks = {
        "keys": [
            {
                "kty": "EC",
                "crv": "P-256",
                "x": _b64url_uint(numbers.x),
                "y": _b64url_uint(numbers.y),
                "kid": kid,
                "use": "sig",
                "alg": "ES256",
            }
        ]
    }

    class JwksHandler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:  # noqa: N802
            if self.path != "/auth/v1/.well-known/jwks.json":
                self.send_response(404)
                self.end_headers()
                return
            body = json.dumps(jwks).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, format: str, *args: object) -> None:
            return

    server = ThreadingHTTPServer(("127.0.0.1", 0), JwksHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        settings = Settings(
            _env_file=None,
            app_env="test",
            supabase_url=f"http://127.0.0.1:{server.server_port}",
        )
        token = jwt.encode(
            {
                "sub": "jwks-user",
                "aud": "authenticated",
                "exp": datetime.now(UTC) + timedelta(seconds=300),
            },
            private_key,
            algorithm="ES256",
            headers={"kid": kid},
        )
        response = _make_client(settings).get(
            "/whoami", headers={"Authorization": f"Bearer {token}"}
        )

        assert response.status_code == 200
        assert response.json() == {"subject": "jwks-user", "method": "supabase_jwt"}
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=2)
