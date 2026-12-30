"""Shared test configuration."""

import os
from collections.abc import Generator, Iterator
from contextlib import contextmanager

# Set test defaults before the app modules read settings.
os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("AUTH_DEV_MODE", "false")
os.environ.setdefault("SUPABASE_URL", "")
os.environ.setdefault("SUPABASE_JWT_SECRET", "")
os.environ.setdefault("CORS_ORIGINS", "http://localhost:3000")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import Engine, create_engine  # noqa: E402
from sqlalchemy.orm import Session, sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app.core.config import Settings, get_settings  # noqa: E402
from app.core.database import dispose_engine, get_db  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db import models as _models  # noqa: E402,F401
from app.main import create_app  # noqa: E402


@pytest.fixture(autouse=True)
def _reset_caches() -> None:
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()
    dispose_engine()


@pytest.fixture
def settings() -> Settings:
    return Settings(_env_file=None, app_env="test")


@pytest.fixture
def dev_settings() -> Settings:
    return Settings(_env_file=None, app_env="test", auth_dev_mode=True)


def make_test_engine() -> Engine:
    """In-memory SQLite shared across TestClient worker threads."""
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    return engine


@contextmanager
def build_api_client(
    engine: Engine, settings: Settings, places_provider: object | None = None
) -> Iterator[TestClient]:
    session_factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    app = create_app()

    def override_get_db() -> Generator[Session, None, None]:
        session = session_factory()
        try:
            yield session
        except Exception:
            session.rollback()
            raise
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_settings] = lambda: settings
    if places_provider is not None:
        from app.modules.places.providers import get_places_provider

        app.dependency_overrides[get_places_provider] = lambda: places_provider
    with TestClient(app) as client:
        yield client


@pytest.fixture
def api_client(dev_settings: Settings, engine: Engine) -> Generator[TestClient, None, None]:
    """Authenticated-by-header client sharing the test engine with the test."""
    with build_api_client(engine, dev_settings) as client:
        yield client


@pytest.fixture
def engine() -> Generator[Engine, None, None]:
    test_engine = make_test_engine()
    yield test_engine
    test_engine.dispose()
