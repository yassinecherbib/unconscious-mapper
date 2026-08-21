"""
Async wrapper for supabase-py queries.
Wraps sync .execute() calls with asyncio.to_thread to prevent event loop blocking.
"""
import asyncio
from typing import Any


async def execute_async(query_builder) -> Any:
    """Execute a supabase query builder asynchronously by running .execute() in a thread."""
    return await asyncio.to_thread(query_builder.execute)
