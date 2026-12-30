"""Private plans, responses, photos and place annotations."""

import sqlalchemy as sa
from alembic import op

revision = "0005_outings"
down_revision = "0004_collections"
branch_labels = None
depends_on = None


def common():
    return [
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("author", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        *(
            sa.Column(n, sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)
            for n in ["created_at", "updated_at"]
        ),
    ]


def upgrade():
    op.create_table(
        "outings",
        *common(),
        sa.Column(
            "group_id",
            sa.Uuid(),
            sa.ForeignKey("groups.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column("state", sa.String(12), nullable=False),
        sa.Column("details", sa.JSON(), nullable=False),
        sa.Column("contributions", sa.JSON(), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
    )
    op.create_table(
        "outing_photos",
        *common(),
        sa.Column(
            "outing_id",
            sa.Uuid(),
            sa.ForeignKey("outings.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column("jpeg", sa.LargeBinary(), nullable=False),
    )
    op.create_table(
        "place_marks",
        sa.Column("group_id", sa.Uuid(), primary_key=True),
        sa.Column("place_id", sa.Uuid(), primary_key=True),
        sa.Column(
            "user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
        ),
        sa.Column("note", sa.String(500), nullable=False),
        sa.Column("favorite", sa.Boolean(), nullable=False),
        sa.Column("visited", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(
            ["group_id", "place_id"],
            ["group_saved_places.group_id", "group_saved_places.place_id"],
            ondelete="CASCADE",
        ),
    )


def downgrade():
    for table in ["place_marks", "outing_photos", "outings"]:
        op.drop_table(table)
