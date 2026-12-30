"""User model."""

from uuid import UUID
from sqlalchemy import CheckConstraint, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class User(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """An authenticated Covo user.

    Authentication is owned by Supabase. `auth_subject` stores the Supabase JWT
    `sub` claim so a user row can be linked to an auth identity without storing
    passwords. Email addresses are not stored here; Supabase owns them.
    """

    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("length(display_name) > 0", name="ck_users_display_name_not_empty"),
    )

    auth_subject: Mapped[str | None] = mapped_column(
        String(128), unique=True, nullable=True, index=True
    )
    display_name: Mapped[str] = mapped_column(String(80), nullable=False)
    avatar_url: Mapped[str | None] = mapped_column(String(512), nullable=True)


class LoginNotice(Base):
    """One notification reservation per signed session, without the email or token."""

    __tablename__ = "login_notices"
    session_id: Mapped[UUID] = mapped_column(primary_key=True)
