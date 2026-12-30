from uuid import UUID

from sqlalchemy import ForeignKey, ForeignKeyConstraint, Index, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, UUIDPrimaryKeyMixin


class Collection(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "collections"
    __table_args__ = (
        UniqueConstraint("group_id", "id"),
        UniqueConstraint("group_id", "name_key"),
    )

    group_id: Mapped[UUID] = mapped_column(ForeignKey("groups.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(60))
    name_key: Mapped[str] = mapped_column(String(180))


class CollectionPlace(Base):
    __tablename__ = "collection_places"
    __table_args__ = (
        ForeignKeyConstraint(
            ["group_id", "collection_id"], ["collections.group_id", "collections.id"],
            ondelete="CASCADE",
        ),
        ForeignKeyConstraint(
            ["group_id", "place_id"],
            ["group_saved_places.group_id", "group_saved_places.place_id"],
            ondelete="CASCADE",
        ),
        Index("ix_collection_places_saved", "group_id", "place_id"),
    )

    group_id: Mapped[UUID] = mapped_column(primary_key=True)
    collection_id: Mapped[UUID] = mapped_column(primary_key=True)
    place_id: Mapped[UUID] = mapped_column(primary_key=True)
