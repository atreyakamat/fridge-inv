import re
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.sample import SampleBatch, SampleBatchStatus
from app.models.storage import Box

_SERIAL_RE = re.compile(r"^(.*?)(\d+)$")


@dataclass
class ParsedSerial:
    raw: str
    prefix: str
    number: int | None
    digits_len: int


def parse_serial(value: str) -> ParsedSerial:
    cleaned = value.strip()
    match = _SERIAL_RE.match(cleaned)
    if match:
        prefix, digits = match.group(1), match.group(2)
        return ParsedSerial(
            raw=cleaned,
            prefix=prefix.upper(),
            number=int(digits),
            digits_len=len(digits),
        )
    return ParsedSerial(raw=cleaned, prefix=cleaned.upper(), number=None, digits_len=0)


def ranges_overlap(from_a: str, to_a: str, from_b: str, to_b: str) -> bool:
    """Return True if two text-based serial ranges overlap or duplicate each other."""
    fa, ta = parse_serial(from_a), parse_serial(to_a)
    fb, tb = parse_serial(from_b), parse_serial(to_b)

    # Exact string equality or containment
    if fa.raw.upper() == fb.raw.upper() or ta.raw.upper() == tb.raw.upper():
        return True
    if fa.raw.upper() == tb.raw.upper() or ta.raw.upper() == fb.raw.upper():
        return True

    # Both ranges are numeric with the same prefix (e.g., S10001..S10050 and S10040..S10080)
    if (
        fa.number is not None
        and ta.number is not None
        and fb.number is not None
        and tb.number is not None
        and fa.prefix == ta.prefix == fb.prefix == tb.prefix
    ):
        a_lo, a_hi = min(fa.number, ta.number), max(fa.number, ta.number)
        b_lo, b_hi = min(fb.number, tb.number), max(fb.number, tb.number)
        return a_lo <= b_hi and b_lo <= a_hi

    # Fallback: lexicographic overlap for purely non-numeric identifiers
    if fa.number is None and ta.number is None and fb.number is None and tb.number is None:
        a_lo, a_hi = min(fa.raw.upper(), ta.raw.upper()), max(fa.raw.upper(), ta.raw.upper())
        b_lo, b_hi = min(fb.raw.upper(), tb.raw.upper()), max(fb.raw.upper(), tb.raw.upper())
        return a_lo <= b_hi and b_lo <= a_hi

    return False


def serial_matches_query(query: str, serial_from: str, serial_to: str) -> bool:
    """Check whether a searched serial identifier falls inside [serial_from, serial_to]."""
    q = parse_serial(query)
    if not q.raw:
        return False
    q_up = q.raw.upper()
    if q_up in serial_from.upper() or q_up in serial_to.upper():
        return True
    f = parse_serial(serial_from)
    t = parse_serial(serial_to)
    if q.number is not None and f.number is not None and t.number is not None and q.prefix == f.prefix == t.prefix:
        lo, hi = min(f.number, t.number), max(f.number, t.number)
        return lo <= q.number <= hi
    return False


def find_overlapping_batches(
    db: Session,
    *,
    serial_from: str,
    serial_to: str,
    exclude_batch_id: int | None = None,
) -> list[SampleBatch]:
    """Return active sample batches whose serial ranges overlap with [serial_from, serial_to]."""
    stmt = (
        select(SampleBatch)
        .options(joinedload(SampleBatch.box).joinedload(Box.fridge))
        .where(SampleBatch.status == SampleBatchStatus.ACTIVE)
    )
    if exclude_batch_id is not None:
        stmt = stmt.where(SampleBatch.id != exclude_batch_id)

    matches: list[SampleBatch] = []
    for batch in db.execute(stmt).scalars().all():
        if ranges_overlap(serial_from, serial_to, batch.serial_from, batch.serial_to):
            matches.append(batch)
    return matches
