"""Initial laboratory storage schema

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-21 13:00:00
"""
from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa

revision: str = "0001_initial_schema"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("full_name", sa.String(length=120), nullable=False),
        sa.Column("username", sa.String(length=60), nullable=False),
        sa.Column("email", sa.String(length=180), nullable=False),
        sa.Column("hashed_password", sa.String(length=255), nullable=False),
        sa.Column("role", sa.String(length=20), nullable=False, server_default="LAB_USER"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("is_demo", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("username", name="uq_users_username"),
        sa.UniqueConstraint("email", name="uq_users_email"),
    )
    op.create_index("ix_users_id", "users", ["id"])
    op.create_index("ix_users_username", "users", ["username"], unique=True)
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    op.create_table(
        "fridges",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("code", sa.String(length=20), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("location", sa.String(length=200), nullable=False),
        sa.Column("temperature_info", sa.String(length=80), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="ACTIVE"),
        sa.Column("is_demo", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_by_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("code", name="uq_fridges_code"),
    )
    op.create_index("ix_fridges_id", "fridges", ["id"])
    op.create_index("ix_fridges_code", "fridges", ["code"], unique=True)
    op.create_index("ix_fridges_status", "fridges", ["status"])

    op.create_table(
        "units",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("fridge_id", sa.Integer(), sa.ForeignKey("fridges.id", ondelete="CASCADE"), nullable=False),
        sa.Column("code", sa.String(length=10), nullable=False),
        sa.Column("location_code", sa.String(length=40), nullable=False),
        sa.Column("row_label", sa.String(length=2), nullable=False),
        sa.Column("col_number", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("fridge_id", "code", name="uq_unit_fridge_code"),
        sa.UniqueConstraint("fridge_id", "row_label", "col_number", name="uq_unit_fridge_position"),
        sa.UniqueConstraint("location_code", name="uq_units_location_code"),
    )
    op.create_index("ix_units_id", "units", ["id"])
    op.create_index("ix_units_fridge_id", "units", ["fridge_id"])
    op.create_index("ix_units_location_code", "units", ["location_code"], unique=True)

    op.create_table(
        "trays",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("unit_id", sa.Integer(), sa.ForeignKey("units.id", ondelete="CASCADE"), nullable=False),
        sa.Column("code", sa.String(length=10), nullable=False),
        sa.Column("location_code", sa.String(length=60), nullable=False),
        sa.Column("tray_number", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("unit_id", "code", name="uq_tray_unit_code"),
        sa.UniqueConstraint("unit_id", "tray_number", name="uq_tray_unit_number"),
        sa.UniqueConstraint("location_code", name="uq_trays_location_code"),
    )
    op.create_index("ix_trays_id", "trays", ["id"])
    op.create_index("ix_trays_unit_id", "trays", ["unit_id"])
    op.create_index("ix_trays_location_code", "trays", ["location_code"], unique=True)

    op.create_table(
        "boxes",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("fridge_id", sa.Integer(), sa.ForeignKey("fridges.id", ondelete="CASCADE"), nullable=False),
        sa.Column("unit_id", sa.Integer(), sa.ForeignKey("units.id", ondelete="CASCADE"), nullable=False),
        sa.Column("tray_id", sa.Integer(), sa.ForeignKey("trays.id", ondelete="CASCADE"), nullable=False),
        sa.Column("code", sa.String(length=10), nullable=False),
        sa.Column("location_code", sa.String(length=80), nullable=False),
        sa.Column("box_number", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="EMPTY"),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("is_demo", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("tray_id", "code", name="uq_box_tray_code"),
        sa.UniqueConstraint("tray_id", "box_number", name="uq_box_tray_number"),
        sa.UniqueConstraint("location_code", name="uq_boxes_location_code"),
    )
    op.create_index("ix_boxes_id", "boxes", ["id"])
    op.create_index("ix_boxes_fridge_id", "boxes", ["fridge_id"])
    op.create_index("ix_boxes_unit_id", "boxes", ["unit_id"])
    op.create_index("ix_boxes_tray_id", "boxes", ["tray_id"])
    op.create_index("ix_boxes_status", "boxes", ["status"])
    op.create_index("ix_boxes_location_code", "boxes", ["location_code"], unique=True)
    op.create_index("ix_boxes_fridge_status", "boxes", ["fridge_id", "status"])

    op.create_table(
        "box_responsibilities",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("box_id", sa.Integer(), sa.ForeignKey("boxes.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("assigned_by_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("assigned_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("box_id", "user_id", name="uq_box_responsibility_box_user"),
    )
    op.create_index("ix_box_responsibilities_id", "box_responsibilities", ["id"])
    op.create_index("ix_box_responsibilities_box_id", "box_responsibilities", ["box_id"])
    op.create_index("ix_box_responsibilities_user_id", "box_responsibilities", ["user_id"])

    op.create_table(
        "sample_batches",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("batch_code", sa.String(length=40), nullable=False),
        sa.Column("box_id", sa.Integer(), sa.ForeignKey("boxes.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("serial_from", sa.String(length=80), nullable=False),
        sa.Column("serial_to", sa.String(length=80), nullable=False),
        sa.Column("source_project", sa.String(length=160), nullable=False),
        sa.Column("sample_type", sa.String(length=100), nullable=True),
        sa.Column("date_stored", sa.Date(), nullable=False),
        sa.Column("added_by_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("responsible_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="ACTIVE"),
        sa.Column("is_demo", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("batch_code", name="uq_sample_batches_batch_code"),
    )
    op.create_index("ix_sample_batches_id", "sample_batches", ["id"])
    op.create_index("ix_sample_batches_batch_code", "sample_batches", ["batch_code"], unique=True)
    op.create_index("ix_sample_batches_box_id", "sample_batches", ["box_id"])
    op.create_index("ix_sample_batches_serial_from", "sample_batches", ["serial_from"])
    op.create_index("ix_sample_batches_serial_to", "sample_batches", ["serial_to"])
    op.create_index("ix_sample_batches_source_project", "sample_batches", ["source_project"])
    op.create_index("ix_sample_batches_sample_type", "sample_batches", ["sample_type"])
    op.create_index("ix_sample_batches_added_by_id", "sample_batches", ["added_by_id"])
    op.create_index("ix_sample_batches_responsible_user_id", "sample_batches", ["responsible_user_id"])
    op.create_index("ix_sample_batches_status", "sample_batches", ["status"])
    op.create_index("ix_sample_batches_box_status", "sample_batches", ["box_id", "status"])
    op.create_index("ix_sample_batches_serials", "sample_batches", ["serial_from", "serial_to"])

    op.create_table(
        "activity_logs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("action", sa.String(length=80), nullable=False),
        sa.Column("entity_type", sa.String(length=40), nullable=False),
        sa.Column("entity_id", sa.String(length=80), nullable=False),
        sa.Column("entity_label", sa.String(length=160), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("previous_value", sa.JSON(), nullable=True),
        sa.Column("new_value", sa.JSON(), nullable=True),
        sa.Column("performed_by_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_activity_logs_id", "activity_logs", ["id"])
    op.create_index("ix_activity_logs_action", "activity_logs", ["action"])
    op.create_index("ix_activity_logs_entity_type", "activity_logs", ["entity_type"])
    op.create_index("ix_activity_logs_performed_by_id", "activity_logs", ["performed_by_id"])
    op.create_index("ix_activity_entity", "activity_logs", ["entity_type", "entity_id"])
    op.create_index("ix_activity_created_at", "activity_logs", ["created_at"])

    op.create_table(
        "app_settings",
        sa.Column("key", sa.String(length=80), primary_key=True),
        sa.Column("value", sa.Text(), nullable=False),
        sa.Column("description", sa.String(length=255), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("app_settings")
    op.drop_table("activity_logs")
    op.drop_table("sample_batches")
    op.drop_table("box_responsibilities")
    op.drop_table("boxes")
    op.drop_table("trays")
    op.drop_table("units")
    op.drop_table("fridges")
    op.drop_table("users")
