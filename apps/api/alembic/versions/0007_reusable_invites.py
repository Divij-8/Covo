"""Allow reusable member links without changing any existing grant."""

from alembic import op
import sqlalchemy as sa

revision = "0007_reusable_invites"
down_revision = "0006_login_notices"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("group_invitations", sa.Column(
        "reusable", sa.Boolean(), nullable=False, server_default=sa.false()
    ))
    op.create_check_constraint(
        "ck_reusable_member", "group_invitations", "NOT reusable OR role = 'member'"
    )


def downgrade():
    op.execute("UPDATE group_invitations SET status='revoked' WHERE reusable AND status='pending'")
    op.drop_constraint("ck_reusable_member", "group_invitations", type_="check")
    op.drop_column("group_invitations", "reusable")
