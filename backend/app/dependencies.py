"""
FastAPI dependencies:
  - get_current_user      — validates JWT, returns Supabase user object
  - get_db_client         — returns a user-scoped Supabase client
  - check_rate_limit      — legacy wrapper for entry submission rate limit
  - check_rate_limit_v2   — general-purpose fixed-window rate limiter

Rate limiting is persisted in Postgres (rate_limit_buckets + consume_rate_limit
RPC) so counters survive Render spin-downs/restarts and increments are atomic
under concurrency. The in-memory implementation this replaces reset on every
deploy and raced on concurrent requests.
"""
from fastapi import Depends, Header, HTTPException
from supabase import Client

from app.database import get_supabase_admin, get_user_client
from app.db_utils import execute_async

_admin: Client | None = None


def _get_admin() -> Client:
    global _admin
    if _admin is None:
        _admin = get_supabase_admin()
    return _admin

# Rate limit config per endpoint: (max_requests, window_seconds)
RATE_LIMITS: dict[str, tuple[int, int]] = {
    "entries": (5, 3600),    # 5 per hour
    "chat": (30, 3600),      # 30 messages per hour
    "amplify": (10, 3600),   # 10 per hour
}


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


def _rpc_bool(result) -> bool:
    """Normalize a scalar-boolean RPC result from supabase-py."""
    data = getattr(result, "data", None)
    if isinstance(data, list):
        return bool(data[0]) if data else False
    return bool(data)


async def check_rate_limit_v2(user_id: str, endpoint: str, db: Client) -> None:
    """
    Fixed-window rate limiter backed by the consume_rate_limit() RPC.
    Raises 429 when the caller exceeds the configured quota for the window.
    """
    if endpoint not in RATE_LIMITS:
        return  # No limit configured for this endpoint

    max_requests, window_seconds = RATE_LIMITS[endpoint]
    allowed = await execute_async(
        db.rpc(
            "consume_rate_limit",
            {
                "p_user_id": user_id,
                "p_endpoint": endpoint,
                "p_max_requests": max_requests,
                "p_window_seconds": window_seconds,
            },
        )
    )

    if not _rpc_bool(allowed):
        raise HTTPException(
            status_code=429,
            detail=f"Rate limit exceeded for {endpoint}: maximum {max_requests} per {window_seconds//60} minutes",
        )


async def check_rate_limit(user_id: str, db: Client) -> None:
    """Legacy wrapper — entry submission rate limit."""
    await check_rate_limit_v2(user_id, "entries", db)
