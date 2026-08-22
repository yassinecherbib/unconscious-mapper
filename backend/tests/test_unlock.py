import asyncio
import unittest

from app.services.unlock import check_and_unlock


class _Result:
    def __init__(self, data):
        self.data = data


class _RpcOnlyDb:
    """Fails the test if anything other than the try_unlock_chat RPC is used."""

    def __init__(self, data):
        self._data = data
        self.calls = []

    def table(self, *args, **kwargs):
        raise AssertionError("chat_unlocked must be written via RPC, not table update")

    def rpc(self, name, params):
        self.calls.append((name, params))
        return self

    def execute(self):
        return _Result(self._data)


class UnlockGateTests(unittest.TestCase):
    def test_check_and_unlock_uses_try_unlock_chat_rpc(self):
        db = _RpcOnlyDb(True)

        result = asyncio.run(check_and_unlock("user-1", db))

        self.assertTrue(result)
        self.assertEqual(db.calls, [("try_unlock_chat", {"p_user_id": "user-1"})])

    def test_check_and_unlock_reports_locked_state(self):
        db = _RpcOnlyDb(False)

        result = asyncio.run(check_and_unlock("user-1", db))

        self.assertFalse(result)


if __name__ == "__main__":
    unittest.main()
