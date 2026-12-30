"""Add private group collections and links to saved places."""

import sqlalchemy as sa
from alembic import op

revision = "0004_collections"
down_revision = "0003_places"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "collections",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("group_id", sa.Uuid(), sa.ForeignKey("groups.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(60), nullable=False),
        sa.Column("name_key", sa.String(180), nullable=False),
        sa.UniqueConstraint("group_id", "id"),
        sa.UniqueConstraint("group_id", "name_key"),
    )
    op.create_table(
        "collection_places",
        sa.Column("group_id", sa.Uuid(), primary_key=True),
        sa.Column("collection_id", sa.Uuid(), primary_key=True),
        sa.Column("place_id", sa.Uuid(), primary_key=True),
        sa.ForeignKeyConstraint(
            ["group_id", "collection_id"], ["collections.group_id", "collections.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["group_id", "place_id"],
            ["group_saved_places.group_id", "group_saved_places.place_id"],
            ondelete="CASCADE",
        ),
    )
    op.create_index("ix_collection_places_saved", "collection_places", ["group_id", "place_id"])


def downgrade() -> None:
    op.drop_table("collection_places")
    op.drop_table("collections")
