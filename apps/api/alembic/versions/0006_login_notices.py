"""Deduplicate login alerts by session, including concurrent page opens."""

from alembic import op
import sqlalchemy as sa

revision = "0006_login_notices"
down_revision = "0005_outings"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("login_notices", sa.Column("session_id", sa.Uuid(), primary_key=True))


def downgrade():
    op.drop_table("login_notices")
