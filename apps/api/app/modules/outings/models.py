"""Group plans, member contributions and private photographs."""

from uuid import UUID

from sqlalchemy import JSON, ForeignKey, ForeignKeyConstraint, LargeBinary, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class Outing(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "outings"
    group_id: Mapped[UUID] = mapped_column(ForeignKey("groups.id", ondelete="CASCADE"), index=True)
    author: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    state: Mapped[str] = mapped_column(String(12))
    details: Mapped[dict] = mapped_column(JSON)
    contributions: Mapped[dict] = mapped_column(JSON, default=dict)
    revision: Mapped[int] = mapped_column(default=1)


class Photograph(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "outing_photos"
    outing_id: Mapped[UUID] = mapped_column(
        ForeignKey("outings.id", ondelete="CASCADE"), index=True
    )
    author: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    jpeg: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)


class PlaceMark(Base):
    __tablename__ = "place_marks"
    __table_args__ = (
        ForeignKeyConstraint(
            ["group_id", "place_id"],
            ["group_saved_places.group_id", "group_saved_places.place_id"],
            ondelete="CASCADE",
        ),
    )
    group_id: Mapped[UUID] = mapped_column(primary_key=True)
    place_id: Mapped[UUID] = mapped_column(primary_key=True)
    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    note: Mapped[str] = mapped_column(String(500), default="")
    favorite: Mapped[bool] = mapped_column(default=False)
    visited: Mapped[bool] = mapped_column(default=False)
