"""Enable row level security on every table (PostgreSQL only)

Hosted Postgres such as Supabase can expose the public schema over an HTTP API.
With RLS on and no policies, those API roles see nothing. The application connects
as the table owner, which is not restricted, so its behaviour is unchanged.

Revision ID: 0003_enable_rls
Revises: 0002_fridge_metadata
"""
from collections.abc import Sequence

from alembic import op

revision: str = "0003_enable_rls"
down_revision: str | None = "0002_fridge_metadata"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLES = (
    "users", "fridges", "units", "trays", "boxes", "box_responsibilities",
    "sample_batches", "activity_logs", "app_settings", "alembic_version",
)


def _set_rls(action: str) -> None:
    if op.get_bind().dialect.name != "postgresql":
        return
    for table in TABLES:
        op.execute(f"ALTER TABLE {table} {action} ROW LEVEL SECURITY")


def upgrade() -> None:
    _set_rls("ENABLE")


def downgrade() -> None:
    _set_rls("DISABLE")
