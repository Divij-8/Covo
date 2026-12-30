"""Database engine and session management."""

from collections.abc import Generator
from functools import lru_cache

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings


@lru_cache
def get_engine() -> Engine:
    """Create the SQLAlchemy engine once per process."""
    settings = get_settings()
    if settings.is_production and "pooler.supabase.com" in settings.database_url:
        from sqlalchemy import event
        from sqlalchemy.pool import NullPool

        engine = create_engine(
            settings.database_url,
            poolclass=NullPool,
            connect_args={"prepare_threshold": None},
        )

        @event.listens_for(engine, "begin")
        def select_private_schema(connection):
            connection.exec_driver_sql("SET LOCAL search_path TO covo")

        return engine
    return create_engine(settings.database_url, pool_pre_ping=True, future=True)


@lru_cache
def get_session_factory() -> sessionmaker[Session]:
    """Create the session factory bound to the shared engine."""
    return sessionmaker(bind=get_engine(), autoflush=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency that yields a database session per request."""
    session = get_session_factory()()
    try:
        yield session
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


def dispose_engine() -> None:
    """Dispose the engine and clear cached factories (used on shutdown and in tests)."""
    if get_engine.cache_info().currsize:
        get_engine().dispose()
    get_engine.cache_clear()
    get_session_factory.cache_clear()
