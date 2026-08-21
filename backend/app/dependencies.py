"""
FastAPI dependencies:
  - get_current_user      — validates JWT, returns Supabase user object
  - get_db_client         — returns a user-scoped Supabase client
  - check_rate_limit      — legacy wrapper for entry submission rate limit
  - check_rate_limit_v2   — general-purpose sliding-window rate limiter
"""
from collections import defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import Depends, Header, HTTPException
from supabase import Client

from app.database import get_supabase_admin, get_user_client

_admin: Client | None = None


def _get_admin() -> Client:
    global _admin
    if _admin is None:
        _admin = get_supabase_admin()
    return _admin

# Rate limit config per endpoint
RATE_LIMITS: dict[str, tuple[int, int]] = {
    "entries": (5, 3600),    # 5 per hour
    "chat": (30, 3600),      # 30 messages per hour
    "amplify": (10, 3600),   # 10 per hour
}

_rate_limiter_state: dict[tuple[str, str], list[datetime]] = defaultdict(list)


def _extract_token(authorization: str) -> str:
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Invalid Authorization header format")
    return authorization.split(" ", 1)[1]


async def get_current_user(authorization: str = Header(...)):
    """Validate the Supabase JWT and return the authenticated user object."""
    token = _extract_token(authorization)
    try:
        result = _get_admin().auth.get_user(token)
        if not result.user:
            raise HTTPException(status_code=401, detail="Invalid or expired token")
        return result.user
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")


async def get_db_client(authorization: str = Header(...)) -> Client:
    """Return a user-scoped Supabase client (respects RLS)."""
    token = _extract_token(authorization)
    return get_user_client(token)


async def check_rate_limit_v2(user_id: str, endpoint: str) -> None:
    """General-purpose rate limiter. endpoint must be a key in RATE_LIMITS."""
    if endpoint not in RATE_LIMITS:
        return  # No limit configured for this endpoint

    max_requests, window_seconds = RATE_LIMITS[endpoint]
    now = datetime.now(timezone.utc)
    window_start = now - timedelta(seconds=window_seconds)
    key = (user_id, endpoint)

    _rate_limiter_state[key] = [
        t for t in _rate_limiter_state[key] if t > window_start
    ]

    if len(_rate_limiter_state[key]) >= max_requests:
        raise HTTPException(
            status_code=429,
            detail=f"Rate limit exceeded for {endpoint}: maximum {max_requests} per {window_seconds//60} minutes",
        )

    _rate_limiter_state[key].append(now)


async def check_rate_limit(user_id: str) -> None:
    """Legacy wrapper — entry submission rate limit."""
    await check_rate_limit_v2(user_id, "entries")
