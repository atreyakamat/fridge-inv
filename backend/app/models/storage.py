import enum
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class FridgeStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    INACTIVE = "INACTIVE"
    ARCHIVED = "ARCHIVED"


class BoxStatus(str, enum.Enum):
    EMPTY = "EMPTY"
    OCCUPIED = "OCCUPIED"
    RESERVED = "RESERVED"
    UNAVAILABLE = "UNAVAILABLE"


class Fridge(Base):
    __tablename__ = "fridges"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    code: Mapped[str] = mapped_column(String(20), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    location: Mapped[str] = mapped_column(String(200), nullable=False)
    department: Mapped[str | None] = mapped_column(String(120), nullable=True)
    temperature_info: Mapped[str | None] = mapped_column(String(80), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[FridgeStatus] = mapped_column(
        Enum(FridgeStatus, name="fridge_status_enum", native_enum=False, length=20),
        default=FridgeStatus.ACTIVE,
        nullable=False,
        index=True,
    )
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    created_by = relationship("User", foreign_keys=[created_by_id])
    units = relationship("Unit", back_populates="fridge", cascade="all, delete-orphan", order_by="Unit.row_label, Unit.col_number")
    boxes = relationship("Box", back_populates="fridge", cascade="all, delete-orphan")


class Unit(Base):
    __tablename__ = "units"
    __table_args__ = (
        UniqueConstraint("fridge_id", "code", name="uq_unit_fridge_code"),
        UniqueConstraint("fridge_id", "row_label", "col_number", name="uq_unit_fridge_position"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    fridge_id: Mapped[int] = mapped_column(ForeignKey("fridges.id", ondelete="CASCADE"), nullable=False, index=True)
    code: Mapped[str] = mapped_column(String(10), nullable=False)  # A1..E5
    location_code: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)  # F01-A1
    row_label: Mapped[str] = mapped_column(String(2), nullable=False)  # A..E
    col_number: Mapped[int] = mapped_column(Integer, nullable=False)  # 1..5
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    fridge = relationship("Fridge", back_populates="units")
    trays = relationship("Tray", back_populates="unit", cascade="all, delete-orphan", order_by="Tray.tray_number")


class Tray(Base):
    __tablename__ = "trays"
    __table_args__ = (
        UniqueConstraint("unit_id", "code", name="uq_tray_unit_code"),
        UniqueConstraint("unit_id", "tray_number", name="uq_tray_unit_number"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    unit_id: Mapped[int] = mapped_column(ForeignKey("units.id", ondelete="CASCADE"), nullable=False, index=True)
    code: Mapped[str] = mapped_column(String(10), nullable=False)  # T1..T4
    location_code: Mapped[str] = mapped_column(String(60), unique=True, index=True, nullable=False)  # F01-A1-T1
    tray_number: Mapped[int] = mapped_column(Integer, nullable=False)  # 1..4
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    unit = relationship("Unit", back_populates="trays")
    boxes = relationship("Box", back_populates="tray", cascade="all, delete-orphan", order_by="Box.box_number")


class Box(Base):
    __tablename__ = "boxes"
    __table_args__ = (
        UniqueConstraint("tray_id", "code", name="uq_box_tray_code"),
        UniqueConstraint("tray_id", "box_number", name="uq_box_tray_number"),
        Index("ix_boxes_fridge_status", "fridge_id", "status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    fridge_id: Mapped[int] = mapped_column(ForeignKey("fridges.id", ondelete="CASCADE"), nullable=False, index=True)
    unit_id: Mapped[int] = mapped_column(ForeignKey("units.id", ondelete="CASCADE"), nullable=False, index=True)
    tray_id: Mapped[int] = mapped_column(ForeignKey("trays.id", ondelete="CASCADE"), nullable=False, index=True)
    code: Mapped[str] = mapped_column(String(10), nullable=False)  # B1..B4
    location_code: Mapped[str] = mapped_column(String(80), unique=True, index=True, nullable=False)  # F01-A1-T1-B1
    box_number: Mapped[int] = mapped_column(Integer, nullable=False)  # 1..4
    status: Mapped[BoxStatus] = mapped_column(
        Enum(BoxStatus, name="box_status_enum", native_enum=False, length=20),
        default=BoxStatus.EMPTY,
        nullable=False,
        index=True,
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    fridge = relationship("Fridge", back_populates="boxes")
    unit = relationship("Unit")
    tray = relationship("Tray", back_populates="boxes")
    responsibilities = relationship(
        "BoxResponsibility",
        back_populates="box",
        cascade="all, delete-orphan",
    )
    sample_batches = relationship("SampleBatch", back_populates="box")


class BoxResponsibility(Base):
    __tablename__ = "box_responsibilities"
    __table_args__ = (UniqueConstraint("box_id", "user_id", name="uq_box_responsibility_box_user"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    box_id: Mapped[int] = mapped_column(ForeignKey("boxes.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    assigned_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    assigned_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    box = relationship("Box", back_populates="responsibilities")
    user = relationship("User", foreign_keys=[user_id], back_populates="box_responsibilities")
    assigned_by = relationship("User", foreign_keys=[assigned_by_id])
