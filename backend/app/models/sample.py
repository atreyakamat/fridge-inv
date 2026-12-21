import enum
from datetime import date, datetime, timezone

from sqlalchemy import Boolean, Date, DateTime, Enum, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class SampleBatchStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    ARCHIVED = "ARCHIVED"


class SampleBatch(Base):
    __tablename__ = "sample_batches"
    __table_args__ = (
        Index("ix_sample_batches_box_status", "box_id", "status"),
        Index("ix_sample_batches_serials", "serial_from", "serial_to"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    batch_code: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)
    box_id: Mapped[int] = mapped_column(ForeignKey("boxes.id", ondelete="RESTRICT"), nullable=False, index=True)
    serial_from: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    serial_to: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    source_project: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    sample_type: Mapped[str | None] = mapped_column(String(100), nullable=True, index=True)
    date_stored: Mapped[date] = mapped_column(Date, nullable=False)
    added_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    responsible_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[SampleBatchStatus] = mapped_column(
        Enum(SampleBatchStatus, name="sample_batch_status_enum", native_enum=False, length=20),
        default=SampleBatchStatus.ACTIVE,
        nullable=False,
        index=True,
    )
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    box = relationship("Box", back_populates="sample_batches")
    added_by = relationship("User", foreign_keys=[added_by_id], back_populates="added_batches")
    responsible_user = relationship("User", foreign_keys=[responsible_user_id], back_populates="responsible_batches")
