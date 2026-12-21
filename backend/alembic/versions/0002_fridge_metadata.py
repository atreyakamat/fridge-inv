"""Add optional department and notes columns to fridges

Revision ID: 0002_fridge_metadata
Revises: 0001_initial_schema
Create Date: 2026-12-21 15:05:00
"""
from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa

revision: str = "0002_fridge_metadata"
down_revision: str | None = "0001_initial_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("fridges", sa.Column("department", sa.String(length=120), nullable=True))
    op.add_column("fridges", sa.Column("notes", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("fridges", "notes")
    op.drop_column("fridges", "department")
