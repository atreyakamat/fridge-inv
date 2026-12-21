from typing import Any

from sqlalchemy.orm import Session

from app.models.activity import ActivityLog


def log_activity(
    db: Session,
    *,
    action: str,
    entity_type: str,
    entity_id: str | int,
    entity_label: str | None = None,
    description: str | None = None,
    previous_value: dict[str, Any] | None = None,
    new_value: dict[str, Any] | None = None,
    performed_by_id: int | None = None,
) -> ActivityLog:
    entry = ActivityLog(
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id),
        entity_label=entity_label,
        description=description,
        previous_value=previous_value,
        new_value=new_value,
        performed_by_id=performed_by_id,
    )
    db.add(entry)
    return entry
