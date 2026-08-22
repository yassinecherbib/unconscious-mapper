"""
Phase 4 — Unlock Gate Service

Checks whether a user has met both unlock conditions:
  - entry_count >= 7
  - days since first_entry_at >= 7

When both pass for the first time, sets chat_unlocked = true on the profile.
This check runs server-side after every entry submission — never trusted from frontend.

The gate decision AND the privileged write happen inside the SECURITY DEFINER
RPC `try_unlock_chat`: profiles.chat_unlocked is not directly writable by
authenticated roles, so neither this service nor any user-supplied token can
set it outside the server-side rule.
"""
from datetime import datetime, timezone

from supabase import Client

from app.db_utils import execute_async


def _rpc_bool(result) -> bool:
    """Normalize a scalar-boolean RPC result from supabase-py."""
    data = getattr(result, "data", None)
    if isinstance(data, list):
        return bool(data[0]) if data else False
    return bool(data)


async def check_and_unlock(user_id: str, db: Client) -> bool:
    """
    Returns True if chat was just unlocked or was already unlocked.
    Returns False if conditions are not yet met.

    All state reads and the chat_unlocked write are performed atomically by the
    try_unlock_chat RPC (7 entries + 7 days enforced in SQL).
    """
    result = await execute_async(
        db.rpc("try_unlock_chat", {"p_user_id": user_id})
    )
    return _rpc_bool(result)


async def get_unlock_progress(user_id: str, db: Client) -> dict:
    """
    Returns unlock progress for the LockedOverlay UI component.
    Example: { entry_count: 5, days_elapsed: 3, unlocked: false }
    """
    result = await execute_async(
        db.table("profiles")
        .select("entry_count, first_entry_at, chat_unlocked")
        .eq("id", user_id)
        .maybe_single()
    )

    if not result.data:
        return {"entry_count": 0, "days_elapsed": 0, "unlocked": False}

    profile = result.data
    days_elapsed = 0
    if profile.get("first_entry_at"):
        first = datetime.fromisoformat(profile["first_entry_at"])
        if first.tzinfo is None:
            first = first.replace(tzinfo=timezone.utc)
        else:
            first = first.astimezone(timezone.utc)
        days_elapsed = (datetime.now(timezone.utc) - first).days

    return {
        "entry_count": profile.get("entry_count", 0),
        "days_elapsed": days_elapsed,
        "unlocked": profile.get("chat_unlocked", False),
    }
