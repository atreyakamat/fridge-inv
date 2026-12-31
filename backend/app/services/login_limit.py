"""In-memory limit on failed sign-ins. Counts are per process and reset on restart."""
import time
from collections import defaultdict, deque

from fastapi import HTTPException, status

from app.core.config import get_settings

WINDOW_SECONDS = 15 * 60
_failures: dict[tuple[str, ...], deque[float]] = defaultdict(deque)


def _recent(key: tuple[str, ...]) -> int:
    entries = _failures[key]
    cutoff = time.monotonic() - WINDOW_SECONDS
    while entries and entries[0] < cutoff:
        entries.popleft()
    return len(entries)


def check_allowed(ip: str, username: str) -> None:
    settings = get_settings()
    if (
        _recent(("ip", ip, username)) >= settings.LOGIN_MAX_FAILURES_PER_IP
        # A second, higher cap covers attackers who rotate or spoof addresses.
        or _recent(("user", username)) >= settings.LOGIN_MAX_FAILURES_PER_USER
    ):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many failed sign-in attempts. Try again in 15 minutes.",
        )


def record_failure(ip: str, username: str) -> None:
    now = time.monotonic()
    _failures[("ip", ip, username)].append(now)
    _failures[("user", username)].append(now)


def clear(ip: str, username: str) -> None:
    _failures.pop(("ip", ip, username), None)
    _failures.pop(("user", username), None)


def reset_all() -> None:
    _failures.clear()
