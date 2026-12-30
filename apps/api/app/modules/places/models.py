"""Place models.

Covo-owned records and provider-sourced records are kept in separate tables:

- ``places`` holds only Covo-owned data: the internal place id, the Covo
  category, who first added it and timestamps. Saved-place links point here.
- ``place_provider_data`` holds every externally sourced field (name, address,
  coordinates, rating, photo references, provider metadata) as a replaceable
  snapshot. Deleting a snapshot never deletes the Covo place or group saves.
- ``group_saved_places`` links a private group to a canonical Covo place. A
  unique constraint prevents duplicate saves of the same place in one group.
"""

import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import (
    JSON,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, str_enum


class DiscoveryCategory(StrEnum):
    FOOD = "food"
    CAFES = "cafes"
    ACTIVITIES = "activities"
    VIEWPOINTS = "viewpoints"
    HIDDEN_GEMS = "hidden_gems"
    RIDE_DESTINATIONS = "ride_destinations"


class Place(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Canonical Covo place. Holds no provider-sourced fields."""

    __tablename__ = "places"
    __table_args__ = (
        CheckConstraint(
            "category IN ('food', 'cafes', 'activities', 'viewpoints', "
            "'hidden_gems', 'ride_destinations')",
            name="ck_places_category_valid",
        ),
        Index("ix_places_created_by_user_id", "created_by_user_id"),
    )

    category: Mapped[DiscoveryCategory] = mapped_column(
        str_enum(DiscoveryCategory), nullable=False
    )
    created_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    provider_data: Mapped[list["PlaceProviderData"]] = relationship(
        back_populates="place", cascade="all, delete-orphan"
    )
    saves: Mapped[list["GroupSavedPlace"]] = relationship(
        back_populates="place", cascade="all, delete-orphan"
    )


class PlaceProviderData(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """A replaceable snapshot of externally sourced place data."""

    __tablename__ = "place_provider_data"
    __table_args__ = (
        UniqueConstraint(
            "provider", "provider_place_id", name="uq_place_provider_data_provider_external"
        ),
        UniqueConstraint(
            "place_id", "provider", name="uq_place_provider_data_place_provider"
        ),
        CheckConstraint(
            "latitude IS NULL OR (latitude >= -90 AND latitude <= 90)",
            name="ck_place_provider_data_latitude",
        ),
        CheckConstraint(
            "longitude IS NULL OR (longitude >= -180 AND longitude <= 180)",
            name="ck_place_provider_data_longitude",
        ),
        CheckConstraint(
            "rating IS NULL OR (rating >= 0 AND rating <= 5)",
            name="ck_place_provider_data_rating",
        ),
        CheckConstraint(
            "rating_count IS NULL OR rating_count >= 0",
            name="ck_place_provider_data_rating_count",
        ),
        Index("ix_place_provider_data_place_id", "place_id"),
        Index("ix_place_provider_data_provider", "provider"),
    )

    place_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("places.id", ondelete="CASCADE"), nullable=False
    )
    provider: Mapped[str] = mapped_column(String(32), nullable=False)
    provider_place_id: Mapped[str] = mapped_column(String(255), nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    address: Mapped[str | None] = mapped_column(String(512), nullable=True)
    area: Mapped[str | None] = mapped_column(String(160), nullable=True)
    city: Mapped[str | None] = mapped_column(String(120), nullable=True)
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    rating: Mapped[float | None] = mapped_column(Float, nullable=True)
    rating_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    photo_refs: Mapped[list[str]] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"),
        nullable=False,
        default=list,
        server_default=text("'[]'"),
    )
    provider_metadata: Mapped[dict] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"),
        nullable=False,
        default=dict,
        server_default=text("'{}'"),
    )
    fetched_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    place: Mapped[Place] = relationship(back_populates="provider_data")


class GroupSavedPlace(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """A Covo place saved by a private group."""

    __tablename__ = "group_saved_places"
    __table_args__ = (
        UniqueConstraint("group_id", "place_id", name="uq_group_saved_places_group_place"),
        Index("ix_group_saved_places_group_id", "group_id"),
        Index("ix_group_saved_places_place_id", "place_id"),
        Index("ix_group_saved_places_saved_by_user_id", "saved_by_user_id"),
    )

    group_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("groups.id", ondelete="CASCADE"), nullable=False
    )
    place_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("places.id", ondelete="CASCADE"), nullable=False
    )
    saved_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    place: Mapped[Place] = relationship(back_populates="saves")
