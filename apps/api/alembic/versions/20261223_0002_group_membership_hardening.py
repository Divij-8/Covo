"""Harden membership and invitation constraints.

Adds role/status checks, one-owner-per-group index and invitation consumer
tracking.

Revision ID: 0002_membership_hardening
Revises: 0001_initial_core
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002_membership_hardening"
down_revision: str | Sequence[str] | None = "0001_initial_core"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_check_constraint(
        "ck_group_members_role_valid",
        "group_members",
        "role IN ('owner', 'admin', 'member')",
    )
    op.create_index(
        "uq_group_members_one_owner",
        "group_members",
        ["group_id"],
        unique=True,
        postgresql_where=sa.text("role = 'owner'"),
    )

    op.add_column(
        "group_invitations",
        sa.Column("accepted_by_id", sa.Uuid(), nullable=True),
    )
    op.create_foreign_key(
        "fk_group_invitations_accepted_by_id_users",
        "group_invitations",
        "users",
        ["accepted_by_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index(
        "ix_group_invitations_accepted_by_id", "group_invitations", ["accepted_by_id"]
    )
    op.create_check_constraint(
        "ck_group_invitations_role_valid",
        "group_invitations",
        "role IN ('admin', 'member')",
    )
    op.create_check_constraint(
        "ck_group_invitations_status_valid",
        "group_invitations",
        "status IN ('pending', 'accepted', 'declined', 'revoked', 'expired')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_group_invitations_status_valid", "group_invitations", type_="check")
    op.drop_constraint("ck_group_invitations_role_valid", "group_invitations", type_="check")
    op.drop_index("ix_group_invitations_accepted_by_id", table_name="group_invitations")
    op.drop_constraint(
        "fk_group_invitations_accepted_by_id_users", "group_invitations", type_="foreignkey"
    )
    op.drop_column("group_invitations", "accepted_by_id")

    op.drop_index("uq_group_members_one_owner", table_name="group_members")
    op.drop_constraint("ck_group_members_role_valid", "group_members", type_="check")
