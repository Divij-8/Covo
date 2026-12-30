"""Add Covo places, replaceable provider snapshots and group saved places.

Revision ID: 0003_places
Revises: 0002_membership_hardening
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0003_places"
down_revision: str | Sequence[str] | None = "0002_membership_hardening"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "places",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("category", sa.String(length=32), nullable=False),
        sa.Column("created_by_user_id", sa.Uuid(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "category IN ('food', 'cafes', 'activities', 'viewpoints', "
            "'hidden_gems', 'ride_destinations')",
            name="ck_places_category_valid",
        ),
        sa.ForeignKeyConstraint(
            ["created_by_user_id"], ["users.id"], ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_places_created_by_user_id", "places", ["created_by_user_id"])

    op.create_table(
        "place_provider_data",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("place_id", sa.Uuid(), nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("provider_place_id", sa.String(length=255), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("address", sa.String(length=512), nullable=True),
        sa.Column("area", sa.String(length=160), nullable=True),
        sa.Column("city", sa.String(length=120), nullable=True),
        sa.Column("latitude", sa.Float(), nullable=True),
        sa.Column("longitude", sa.Float(), nullable=True),
        sa.Column("rating", sa.Float(), nullable=True),
        sa.Column("rating_count", sa.Integer(), nullable=True),
        sa.Column(
            "photo_refs",
            sa.JSON().with_variant(postgresql.JSONB(), "postgresql"),
            server_default=sa.text("'[]'"),
            nullable=False,
        ),
        sa.Column(
            "provider_metadata",
            sa.JSON().with_variant(postgresql.JSONB(), "postgresql"),
            server_default=sa.text("'{}'"),
            nullable=False,
        ),
        sa.Column(
            "fetched_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "latitude IS NULL OR (latitude >= -90 AND latitude <= 90)",
            name="ck_place_provider_data_latitude",
        ),
        sa.CheckConstraint(
            "longitude IS NULL OR (longitude >= -180 AND longitude <= 180)",
            name="ck_place_provider_data_longitude",
        ),
        sa.CheckConstraint(
            "rating IS NULL OR (rating >= 0 AND rating <= 5)",
            name="ck_place_provider_data_rating",
        ),
        sa.CheckConstraint(
            "rating_count IS NULL OR rating_count >= 0",
            name="ck_place_provider_data_rating_count",
        ),
        sa.ForeignKeyConstraint(["place_id"], ["places.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "provider", "provider_place_id", name="uq_place_provider_data_provider_external"
        ),
        sa.UniqueConstraint(
            "place_id", "provider", name="uq_place_provider_data_place_provider"
        ),
    )
    op.create_index(
        "ix_place_provider_data_place_id", "place_provider_data", ["place_id"]
    )
    op.create_index(
        "ix_place_provider_data_provider", "place_provider_data", ["provider"]
    )

    op.create_table(
        "group_saved_places",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("group_id", sa.Uuid(), nullable=False),
        sa.Column("place_id", sa.Uuid(), nullable=False),
        sa.Column("saved_by_user_id", sa.Uuid(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["group_id"], ["groups.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["place_id"], ["places.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["saved_by_user_id"], ["users.id"], ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "group_id", "place_id", name="uq_group_saved_places_group_place"
        ),
    )
    op.create_index(
        "ix_group_saved_places_group_id", "group_saved_places", ["group_id"]
    )
    op.create_index(
        "ix_group_saved_places_place_id", "group_saved_places", ["place_id"]
    )
    op.create_index(
        "ix_group_saved_places_saved_by_user_id",
        "group_saved_places",
        ["saved_by_user_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_group_saved_places_saved_by_user_id", table_name="group_saved_places"
    )
    op.drop_index("ix_group_saved_places_place_id", table_name="group_saved_places")
    op.drop_index("ix_group_saved_places_group_id", table_name="group_saved_places")
    op.drop_table("group_saved_places")

    op.drop_index(
        "ix_place_provider_data_provider", table_name="place_provider_data"
    )
    op.drop_index(
        "ix_place_provider_data_place_id", table_name="place_provider_data"
    )
    op.drop_table("place_provider_data")

    op.drop_index("ix_places_created_by_user_id", table_name="places")
    op.drop_table("places")
