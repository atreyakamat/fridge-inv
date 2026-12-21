import csv
import io

from fastapi import APIRouter, Depends, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.api.serializers import compute_fridge_stats
from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.sample import SampleBatch, SampleBatchStatus
from app.models.storage import Box, BoxResponsibility, BoxStatus, Fridge
from app.models.user import User
from app.schemas.report import (
    FridgeOccupancyReportRow,
    ProjectBreakdownRow,
    ReportsOverviewOut,
    UserUtilizationRow,
)

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("/overview", response_model=ReportsOverviewOut)
def get_reports_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ReportsOverviewOut:
    fridges = db.execute(select(Fridge).order_by(Fridge.code)).scalars().all()
    by_fridge: list[FridgeOccupancyReportRow] = []
    for f in fridges:
        stats = compute_fridge_stats(db, f.id)
        by_fridge.append(
            FridgeOccupancyReportRow(
                fridge_id=f.id,
                fridge_code=f.code,
                fridge_name=f.name,
                location=f.location,
                status=f.status.value,
                total_boxes=stats.total_boxes,
                occupied_boxes=stats.occupied_boxes,
                empty_boxes=stats.empty_boxes,
                reserved_boxes=stats.reserved_boxes,
                unavailable_boxes=stats.unavailable_boxes,
                active_batches=stats.active_batches,
                occupancy_percentage=stats.occupancy_percentage,
            )
        )

    users = db.execute(select(User).order_by(User.full_name)).scalars().all()
    resps = db.execute(
        select(BoxResponsibility.user_id, Box.status).join(Box, BoxResponsibility.box_id == Box.id)
    ).all()
    user_box_stats: dict[int, dict[str, int]] = {}
    for uid, b_status in resps:
        entry = user_box_stats.setdefault(uid, {"total": 0, "occ": 0, "res": 0})
        entry["total"] += 1
        if b_status == BoxStatus.OCCUPIED:
            entry["occ"] += 1
        elif b_status == BoxStatus.RESERVED:
            entry["res"] += 1

    added_active = dict(
        db.execute(
            select(SampleBatch.added_by_id, func.count(SampleBatch.id))
            .where(SampleBatch.status == SampleBatchStatus.ACTIVE, SampleBatch.added_by_id.is_not(None))
            .group_by(SampleBatch.added_by_id)
        ).all()
    )

    by_user = [
        UserUtilizationRow(
            user_id=u.id,
            full_name=u.full_name,
            username=u.username,
            role=u.role.value,
            assigned_boxes=user_box_stats.get(u.id, {}).get("total", 0),
            occupied_assigned_boxes=user_box_stats.get(u.id, {}).get("occ", 0),
            reserved_assigned_boxes=user_box_stats.get(u.id, {}).get("res", 0),
            added_active_batches=int(added_active.get(u.id, 0)),
        )
        for u in users
    ]

    proj_rows = db.execute(
        select(
            SampleBatch.source_project,
            func.count(SampleBatch.id),
            func.count(func.distinct(SampleBatch.box_id)),
        )
        .where(SampleBatch.status == SampleBatchStatus.ACTIVE)
        .group_by(SampleBatch.source_project)
        .order_by(func.count(SampleBatch.id).desc())
    ).all()

    by_project = [
        ProjectBreakdownRow(
            source_project=row[0],
            active_batches=int(row[1]),
            unique_boxes=int(row[2]),
        )
        for row in proj_rows
    ]

    return ReportsOverviewOut(by_fridge=by_fridge, by_user=by_user, by_project=by_project)


@router.get("/export/samples.csv")
def export_samples_csv(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    batches = (
        db.execute(
            select(SampleBatch)
            .options(
                joinedload(SampleBatch.box).joinedload(Box.fridge),
                joinedload(SampleBatch.box).joinedload(Box.unit),
                joinedload(SampleBatch.box).joinedload(Box.tray),
                joinedload(SampleBatch.box)
                .joinedload(Box.responsibilities)
                .joinedload(BoxResponsibility.user),
                joinedload(SampleBatch.added_by),
                joinedload(SampleBatch.responsible_user),
            )
            .order_by(SampleBatch.batch_code)
        )
        .unique()
        .scalars()
        .all()
    )

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "Batch ID",
            "Status",
            "Box Location",
            "Fridge",
            "Unit",
            "Tray",
            "Box",
            "Serial From",
            "Serial To",
            "Source / Project",
            "Sample Type",
            "Date Stored",
            "Added By",
            "Batch Responsible User",
            "Box Responsible User(s)",
            "Notes",
        ]
    )
    for b in batches:
        box_resp = ", ".join(r.user.full_name for r in b.box.responsibilities if r.user is not None)
        writer.writerow(
            [
                b.batch_code,
                b.status.value,
                b.box.location_code,
                b.box.fridge.code,
                b.box.unit.code,
                b.box.tray.code,
                b.box.code,
                b.serial_from,
                b.serial_to,
                b.source_project,
                b.sample_type or "",
                b.date_stored.isoformat(),
                b.added_by.full_name if b.added_by else "",
                b.responsible_user.full_name if b.responsible_user else "",
                box_resp,
                b.notes or "",
            ]
        )

    return Response(
        content=buffer.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="labvault_samples.csv"'},
    )


@router.get("/export/boxes.csv")
def export_boxes_csv(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    boxes = (
        db.execute(
            select(Box)
            .options(
                joinedload(Box.fridge),
                joinedload(Box.unit),
                joinedload(Box.tray),
                joinedload(Box.responsibilities).joinedload(BoxResponsibility.user),
            )
            .order_by(Box.location_code)
        )
        .unique()
        .scalars()
        .all()
    )
    active_counts = dict(
        db.execute(
            select(SampleBatch.box_id, func.count(SampleBatch.id))
            .where(SampleBatch.status == SampleBatchStatus.ACTIVE)
            .group_by(SampleBatch.box_id)
        ).all()
    )

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "Box ID",
            "Fridge",
            "Unit",
            "Tray",
            "Box",
            "Status",
            "Active Sample Batches",
            "Responsible User(s)",
            "Notes",
        ]
    )
    for box in boxes:
        resp = ", ".join(r.user.full_name for r in box.responsibilities if r.user is not None)
        writer.writerow(
            [
                box.location_code,
                box.fridge.code,
                box.unit.code,
                box.tray.code,
                box.code,
                box.status.value,
                int(active_counts.get(box.id, 0)),
                resp,
                box.notes or "",
            ]
        )

    return Response(
        content=buffer.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="labvault_boxes.csv"'},
    )
