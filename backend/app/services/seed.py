from datetime import date

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.models.activity import ActivityLog
from app.models.sample import SampleBatch, SampleBatchStatus
from app.models.setting import AppSetting
from app.models.storage import Box, BoxResponsibility, BoxStatus, Fridge, FridgeStatus
from app.models.user import User, UserRole
from app.services.activity import log_activity
from app.services.storage import generate_fridge_structure, recalculate_box_status

DEFAULT_SETTINGS = [
    ("lab_name", "Laboratory Storage Facility", "Displayed laboratory facility name"),
    ("lab_code", "LAB-01", "Short facility identifier for box labels and reports"),
    ("department", "", "Department or division operating this storage facility"),
    ("institution", "", "Hospital, university, or organization name"),
    ("physical_location", "", "Building, floor, or room details"),
    ("contact_email", "", "Laboratory storage operations contact email"),
    ("description", "", "Short description of laboratory storage scope"),
    ("demo_banner_enabled", "false", "Show a subtle notice when demonstration data is active"),
]


def ensure_default_settings(db: Session) -> None:
    for key, value, description in DEFAULT_SETTINGS:
        existing = db.get(AppSetting, key)
        if not existing:
            db.add(AppSetting(key=key, value=value, description=description))
    db.flush()


def bootstrap_admin(db: Session) -> User:
    """Create the initial administrator account if one does not already exist."""
    settings = get_settings()
    ensure_default_settings(db)

    admin = db.execute(select(User).where(User.username == settings.ADMIN_USERNAME)).scalar_one_or_none()
    if admin:
        return admin

    existing_any_admin = db.execute(select(User).where(User.role == UserRole.ADMIN)).scalars().first()
    if existing_any_admin:
        return existing_any_admin

    if settings.is_production and settings.ADMIN_PASSWORD in ("", "AdminLab@2026"):
        raise RuntimeError(
            "Refusing to create an administrator with an empty or published password. "
            "Set ADMIN_PASSWORD, or set AUTO_BOOTSTRAP_ADMIN=false and use the setup wizard."
        )

    admin = User(
        full_name=settings.ADMIN_FULL_NAME,
        username=settings.ADMIN_USERNAME,
        email=settings.ADMIN_EMAIL,
        hashed_password=hash_password(settings.ADMIN_PASSWORD),
        role=UserRole.ADMIN,
        is_active=True,
        is_demo=False,
    )
    db.add(admin)
    db.flush()
    log_activity(
        db,
        action="USER_CREATED",
        entity_type="user",
        entity_id=admin.id,
        entity_label=admin.username,
        description="Initial administrator account bootstrapped",
        new_value={"username": admin.username, "role": admin.role.value},
        performed_by_id=admin.id,
    )
    db.commit()
    db.refresh(admin)
    return admin


def _get_or_create_demo_user(
    db: Session,
    *,
    username: str,
    full_name: str,
    email: str,
    password: str,
    role: UserRole,
) -> User:
    user = db.execute(select(User).where(User.username == username)).scalar_one_or_none()
    if user:
        return user
    user = User(
        full_name=full_name,
        username=username,
        email=email,
        hashed_password=hash_password(password),
        role=role,
        is_active=True,
        is_demo=True,
    )
    db.add(user)
    db.flush()
    return user


def _get_or_create_demo_fridge(
    db: Session,
    *,
    code: str,
    name: str,
    location: str,
    temperature_info: str,
    description: str,
    created_by_id: int,
) -> Fridge:
    fridge = db.execute(select(Fridge).where(Fridge.code == code)).scalar_one_or_none()
    if fridge:
        return fridge
    fridge = Fridge(
        code=code,
        name=name,
        location=location,
        temperature_info=temperature_info,
        description=description,
        status=FridgeStatus.ACTIVE,
        is_demo=True,
        created_by_id=created_by_id,
    )
    db.add(fridge)
    db.flush()
    generate_fridge_structure(db, fridge, is_demo=True)
    log_activity(
        db,
        action="FRIDGE_CREATED",
        entity_type="fridge",
        entity_id=fridge.id,
        entity_label=f"{fridge.code} - {fridge.name}",
        description=f"[DEMO] Initialized {fridge.name} with 25 units, 100 trays, and 400 boxes",
        new_value={"code": fridge.code, "name": fridge.name, "status": fridge.status.value, "is_demo": True},
        performed_by_id=created_by_id,
    )
    return fridge


def seed_demo_data(db: Session, *, actor: User | None = None, force: bool = False) -> dict[str, int]:
    """Seed realistic synthetic demonstration data. Idempotent unless force=True."""
    admin = actor or bootstrap_admin(db)
    ensure_default_settings(db)

    if not force:
        existing_fridges = db.execute(select(Fridge.id).limit(1)).first()
        if existing_fridges is not None:
            return {"fridges": 0, "boxes_seeded": 0, "sample_batches": 0, "users": 0}

    # Demo users (clearly marked is_demo=True) — showcasing all 4 roles
    maya = _get_or_create_demo_user(
        db,
        username="dr.maya",
        full_name="Dr. Maya Patel",
        email="maya.patel@labvault.local",
        password="LabUser@2026",
        role=UserRole.MEMBER,
    )
    liam = _get_or_create_demo_user(
        db,
        username="liam.chen",
        full_name="Liam Chen",
        email="liam.chen@labvault.local",
        password="LabUser@2026",
        role=UserRole.LAB_USER,
    )
    sofia = _get_or_create_demo_user(
        db,
        username="sofia.rivera",
        full_name="Sofia Rivera",
        email="sofia.rivera@labvault.local",
        password="LabUser@2026",
        role=UserRole.LAB_USER,
    )
    viewer = _get_or_create_demo_user(
        db,
        username="viewer",
        full_name="Audit Viewer",
        email="viewer@labvault.local",
        password="Viewer@2026",
        role=UserRole.VIEWER,
    )

    # Three initial fridges
    _get_or_create_demo_fridge(
        db,
        code="F01",
        name="Fridge 01",
        location="Lab Room 204 — North Wall",
        temperature_info="-80°C (nominal)",
        description="[DEMO DATA] Primary ultra-low freezer for clinical cohorts and genomic extracts.",
        created_by_id=admin.id,
    )
    _get_or_create_demo_fridge(
        db,
        code="F02",
        name="Fridge 02",
        location="Lab Room 204 — East Wall",
        temperature_info="-20°C (nominal)",
        description="[DEMO DATA] Secondary storage for reagents, sera, and longitudinal assay batches.",
        created_by_id=admin.id,
    )
    _get_or_create_demo_fridge(
        db,
        code="F03",
        name="Fridge 03",
        location="Lab Room 208 — Archive Bay",
        temperature_info="-80°C (nominal)",
        description="[DEMO DATA] Backup archive freezer for completed studies and reserve allocations.",
        created_by_id=admin.id,
    )

    def get_box(code: str) -> Box:
        box = db.execute(select(Box).where(Box.location_code == code)).scalar_one()
        return box

    def assign_users(box: Box, users: list[User]) -> None:
        existing = set(
            db.execute(
                select(BoxResponsibility.user_id).where(BoxResponsibility.box_id == box.id)
            )
            .scalars()
            .all()
        )
        for u in users:
            if u.id not in existing:
                db.add(BoxResponsibility(box_id=box.id, user_id=u.id, assigned_by_id=admin.id))
                existing.add(u.id)
        db.flush()

    demo_batches = [
        # Fridge 01 — includes a box with MULTIPLE sample batches from different users!
        ("SB-2026-0001", "F01-A1-T1-B1", "S10001", "S10050", "ONC-2026 Cohort A", "Serum", date(2026, 9, 12), maya, maya, "[DEMO] Baseline blood serum collection"),
        ("SB-2026-0002", "F01-A1-T1-B2", "S10051", "S10100", "ONC-2026 Cohort A", "Serum", date(2026, 9, 14), maya, maya, "[DEMO] Follow-up serum aliquots"),
        ("SB-2026-0003", "F01-A1-T2-B1", "S10101", "S10140", "GEN-442 Sequencing", "DNA Extract", date(2026, 10, 2), liam, liam, "[DEMO] Purified genomic DNA"),
        # Multi-batch shared box (F01-A3-T2-B4)
        ("SB-2026-0004", "F01-A3-T2-B4", "S10201", "S10225", "ONC-2026 Cohort B", "Plasma", date(2026, 10, 18), maya, maya, "[DEMO] Shared box — batch 1 of 2"),
        ("SB-2026-0005", "F01-A3-T2-B4", "IMM-0041", "IMM-0070", "IMM-118 Vaccine Study", "PBMC", date(2026, 11, 3), liam, sofia, "[DEMO] Shared box — batch 2 of 2 (added by Liam, responsible Sofia)"),
        ("SB-2026-0006", "F01-A3-T1-B1", "S10301", "S10350", "GEN-442 Sequencing", "RNA Extract", date(2026, 10, 25), liam, liam, "[DEMO] Total RNA stored on rack 1"),
        ("SB-2026-0007", "F01-A3-T3-B2", "CARD-001", "CARD-032", "CARD-09 Biomarkers", "Plasma", date(2026, 11, 8), sofia, sofia, "[DEMO] Cardiac panel samples"),
        ("SB-2026-0008", "F01-B2-T1-B3", "S10401", "S10440", "ONC-2026 Cohort C", "Tissue Lysate", date(2026, 11, 15), maya, maya, "[DEMO] Primary biopsy lysates"),
        ("SB-2026-0009", "F01-B2-T4-B1", "BIO-2026-01", "BIO-2026-24", "BIO-77 Proteomics", "Whole Blood", date(2026, 11, 22), sofia, sofia, "[DEMO] Proteomics discovery run"),
        ("SB-2026-0010", "F01-C3-T2-B2", "S10501", "S10560", "GEN-442 Sequencing", "DNA Extract", date(2026, 12, 1), liam, liam, "[DEMO] Library prep source tubes"),
        ("SB-2026-0011", "F01-D4-T1-B4", "NEU-1001", "NEU-1025", "NEU-05 Longitudinal", "CSF", date(2026, 12, 4), maya, sofia, "[DEMO] Archived cohort CSF vials"),
        # Fridge 02
        ("SB-2026-0012", "F02-A2-T1-B1", "REA-001", "REA-020", "QC Standards 2026", "Control Serum", date(2026, 10, 10), sofia, sofia, "[DEMO] Internal assay controls"),
        ("SB-2026-0013", "F02-A2-T1-B2", "REA-021", "REA-045", "QC Standards 2026", "Buffer Aliquots", date(2026, 10, 11), sofia, sofia, "[DEMO] Calibration buffers"),
        ("SB-2026-0014", "F02-B1-T2-B3", "VIR-301", "VIR-330", "RESP-2026 Surveillance", "Nasal Swab", date(2026, 11, 5), liam, liam, "[DEMO] Seasonal surveillance swabs"),
        ("SB-2026-0015", "F02-B1-T2-B3", "VIR-331", "VIR-360", "RESP-2026 Surveillance", "Nasal Swab", date(2026, 11, 19), sofia, liam, "[DEMO] Second wave swabs in shared box"),
        ("SB-2026-0016", "F02-C4-T3-B1", "META-010", "META-049", "META-12 Metabolomics", "Urine", date(2026, 12, 2), maya, maya, "[DEMO] Fasting baseline samples"),
        ("SB-2026-0017", "F02-E1-T4-B4", "EP-001", "EP-018", "IMM-118 Vaccine Study", "Serum", date(2026, 12, 9), liam, liam, "[DEMO] Day 28 titer samples"),
        # Fridge 03
        ("SB-2026-0018", "F03-A1-T1-B1", "ARC-0001", "ARC-0100", "Legacy Study 2025", "DNA Extract", date(2026, 8, 20), admin, maya, "[DEMO] Long-term archived DNA"),
        ("SB-2026-0019", "F03-A4-T2-B2", "ARC-0101", "ARC-0150", "Legacy Study 2025", "Plasma", date(2026, 8, 22), admin, sofia, "[DEMO] Backup plasma aliquots"),
        ("SB-2026-0020", "F03-C2-T1-B3", "TRIAL-A01", "TRIAL-A40", "CARD-09 Biomarkers", "Serum", date(2026, 11, 29), sofia, sofia, "[DEMO] Split backup set"),
    ]

    touched_boxes: set[int] = set()
    created_batches = 0

    for code, box_code, s_from, s_to, project, stype, d_stored, added_by, resp_user, notes in demo_batches:
        existing_batch = db.execute(select(SampleBatch).where(SampleBatch.batch_code == code)).scalar_one_or_none()
        if existing_batch:
            continue
        box = get_box(box_code)
        batch = SampleBatch(
            batch_code=code,
            box_id=box.id,
            serial_from=s_from,
            serial_to=s_to,
            source_project=project,
            sample_type=stype,
            date_stored=d_stored,
            added_by_id=added_by.id,
            responsible_user_id=resp_user.id,
            notes=notes,
            status=SampleBatchStatus.ACTIVE,
            is_demo=True,
        )
        db.add(batch)
        db.flush()
        assign_users(box, [resp_user])
        recalculate_box_status(db, box)
        touched_boxes.add(box.id)
        created_batches += 1

        log_activity(
            db,
            action="SAMPLE_CREATED",
            entity_type="sample_batch",
            entity_id=batch.id,
            entity_label=batch.batch_code,
            description=f"[DEMO] Registered {batch.batch_code} ({s_from}–{s_to}) in {box_code}",
            new_value={"box_code": box_code, "serial_from": s_from, "serial_to": s_to, "project": project},
            performed_by_id=added_by.id,
        )

    # Extra archived demo batch for history realism
    if not db.execute(select(SampleBatch).where(SampleBatch.batch_code == "SB-2026-0021")).scalar_one_or_none():
        archived_box = get_box("F01-E5-T4-B4")
        archived_batch = SampleBatch(
            batch_code="SB-2026-0021",
            box_id=archived_box.id,
            serial_from="OLD-001",
            serial_to="OLD-020",
            source_project="Pilot Assay 2025",
            sample_type="Serum",
            date_stored=date(2026, 5, 10),
            added_by_id=liam.id,
            responsible_user_id=liam.id,
            notes="[DEMO] Consumed and archived pilot batch",
            status=SampleBatchStatus.ARCHIVED,
            is_demo=True,
        )
        db.add(archived_batch)
        db.flush()
        recalculate_box_status(db, archived_box)

    # Reserved boxes
    reserved_specs = [
        ("F01-A2-T1-B1", [maya], "[DEMO] Reserved for ONC-2026 Cohort D intake"),
        ("F01-A3-T2-B1", [sofia], "[DEMO] Reserved for Q1 2027 cardiac study"),
        ("F02-A2-T2-B1", [liam], "[DEMO] Reserved for respiratory surveillance expansion"),
        ("F03-B3-T1-B2", [maya, sofia], "[DEMO] Reserved for joint multi-center transfer"),
    ]
    for box_code, users, note in reserved_specs:
        box = get_box(box_code)
        if box.status == BoxStatus.EMPTY:
            box.status = BoxStatus.RESERVED
            box.notes = note
            assign_users(box, users)
            touched_boxes.add(box.id)
            log_activity(
                db,
                action="BOX_RESERVED",
                entity_type="box",
                entity_id=box.id,
                entity_label=box.location_code,
                description=f"[DEMO] Reserved {box.location_code} for {', '.join(u.full_name for u in users)}",
                previous_value={"status": BoxStatus.EMPTY.value},
                new_value={"status": BoxStatus.RESERVED.value},
                performed_by_id=admin.id,
            )

    # Unavailable boxes
    unavailable_specs = [
        ("F01-E5-T1-B1", "[DEMO] Lid latch damaged — awaiting replacement rack"),
        ("F02-D5-T3-B4", "[DEMO] Frost buildup — temporarily out of service"),
        ("F03-E4-T4-B3", "[DEMO] Scheduled shelf inspection"),
    ]
    for box_code, note in unavailable_specs:
        box = get_box(box_code)
        if box.status == BoxStatus.EMPTY:
            box.status = BoxStatus.UNAVAILABLE
            box.notes = note
            touched_boxes.add(box.id)
            log_activity(
                db,
                action="BOX_STATUS_CHANGED",
                entity_type="box",
                entity_id=box.id,
                entity_label=box.location_code,
                description=f"[DEMO] Marked {box.location_code} unavailable: {note}",
                previous_value={"status": BoxStatus.EMPTY.value},
                new_value={"status": BoxStatus.UNAVAILABLE.value},
                performed_by_id=admin.id,
            )

    # Ensure shared demo box F01-A3-T2-B4 shows BOTH responsible users clearly
    shared_box = get_box("F01-A3-T2-B4")
    assign_users(shared_box, [maya, sofia])
    shared_box.notes = "[DEMO] Shared multi-project box managed jointly by Dr. Maya Patel and Sofia Rivera."

    db.commit()
    return {
        "fridges": 3,
        "boxes_seeded": len(touched_boxes),
        "sample_batches": created_batches,
        "users": 4 if viewer.is_demo else 0,
    }


def reset_demo_data(db: Session, *, actor: User) -> dict[str, int]:
    """Safely clear demo sample batches, demo fridges, and demo users, then re-seed fresh demo data.

    Preserves non-demo administrator/user accounts and non-demo fridges/batches.
    """
    demo_batch_ids = list(
        db.execute(select(SampleBatch.id).where(SampleBatch.is_demo.is_(True))).scalars().all()
    )
    if demo_batch_ids:
        db.execute(delete(SampleBatch).where(SampleBatch.id.in_(demo_batch_ids)))

    # Clear demo fridges only if they don't contain non-demo sample batches
    demo_fridges = db.execute(select(Fridge).where(Fridge.is_demo.is_(True))).scalars().all()
    for fridge in demo_fridges:
        has_real_batches = (
            db.execute(
                select(SampleBatch.id)
                .join(Box, SampleBatch.box_id == Box.id)
                .where(Box.fridge_id == fridge.id, SampleBatch.is_demo.is_(False))
                .limit(1)
            ).first()
            is not None
        )
        if not has_real_batches:
            db.delete(fridge)
        else:
            # Reset statuses on demo boxes within preserved fridge
            demo_boxes = db.execute(select(Box).where(Box.fridge_id == fridge.id, Box.is_demo.is_(True))).scalars().all()
            for box in demo_boxes:
                for resp in list(box.responsibilities):
                    db.delete(resp)
                box.notes = None
                box.status = BoxStatus.EMPTY
                recalculate_box_status(db, box)

    # Clear demo users
    demo_users = db.execute(select(User).where(User.is_demo.is_(True), User.id != actor.id)).scalars().all()
    for u in demo_users:
        db.delete(u)

    db.flush()

    log_activity(
        db,
        action="DEMO_DATA_RESET",
        entity_type="system",
        entity_id="demo",
        entity_label="Demonstration Data",
        description="Reset synthetic demonstration data to clean initial state",
        performed_by_id=actor.id,
    )
    db.commit()

    return seed_demo_data(db, actor=actor, force=True)
