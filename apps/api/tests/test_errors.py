"""Error handling and validation tests."""

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.errors import AppError, register_exception_handlers


def _app() -> FastAPI:
    app = FastAPI()
    register_exception_handlers(app)

    @app.get("/items/{item_id}")
    def read_item(item_id: int) -> dict[str, int]:
        return {"item_id": item_id}

    @app.get("/boom")
    def boom() -> None:
        raise AppError(409, "already_exists", "Item already exists.")

    @app.get("/crash")
    def crash() -> None:
        raise RuntimeError("secret internal detail")

    return app


def test_validation_error_has_structured_shape() -> None:
    response = TestClient(_app(), raise_server_exceptions=False).get("/items/abc")

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert error["message"] == "Request validation failed."
    assert error["details"][0]["location"] == ["path", "item_id"]
    assert error["details"][0]["type"] == "int_parsing"


def test_app_error_maps_status_code_and_code() -> None:
    response = TestClient(_app(), raise_server_exceptions=False).get("/boom")

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "already_exists"


def test_unexpected_error_does_not_leak_details() -> None:
    response = TestClient(_app(), raise_server_exceptions=False).get("/crash")

    assert response.status_code == 500
    assert response.json()["error"]["code"] == "internal_error"
    assert "secret internal detail" not in response.text
