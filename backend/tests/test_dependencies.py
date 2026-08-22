import asyncio
import unittest

from fastapi import HTTPException

from app.dependencies import check_rate_limit_v2


class _Result:
    def __init__(self, data):
        self.data = data


class _RpcDb:
    """Fake user-scoped client exposing only what the limiter uses."""

    def __init__(self, data):
        self._data = data
        self.calls = []

    def rpc(self, name, params):
        self.calls.append((name, params))
        return self

    def execute(self):
        return _Result(self._data)


class RateLimitTests(unittest.TestCase):
    def test_allowed_request_calls_rpc_with_configured_quota(self):
        db = _RpcDb(True)

        asyncio.run(check_rate_limit_v2("user-1", "entries", db))

        self.assertEqual(len(db.calls), 1)
        name, params = db.calls[0]
        self.assertEqual(name, "consume_rate_limit")
        self.assertEqual(params["p_user_id"], "user-1")
        self.assertEqual(params["p_endpoint"], "entries")
        self.assertEqual(params["p_max_requests"], 5)
        self.assertEqual(params["p_window_seconds"], 3600)

    def test_denied_request_raises_429(self):
        db = _RpcDb(False)

        with self.assertRaises(HTTPException) as ctx:
            asyncio.run(check_rate_limit_v2("user-1", "chat", db))

        self.assertEqual(ctx.exception.status_code, 429)
        self.assertIn("chat", ctx.exception.detail)

    def test_scalar_result_wrapped_in_list_is_normalized(self):
        db = _RpcDb([False])

        with self.assertRaises(HTTPException) as ctx:
            asyncio.run(check_rate_limit_v2("user-1", "amplify", db))

        self.assertEqual(ctx.exception.status_code, 429)

    def test_unconfigured_endpoint_skips_rpc_entirely(self):
        db = _RpcDb(True)

        asyncio.run(check_rate_limit_v2("user-1", "not-a-limit", db))

        self.assertEqual(db.calls, [])


if __name__ == "__main__":
    unittest.main()
