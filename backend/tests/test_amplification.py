import asyncio
import unittest
from types import SimpleNamespace

import app.services.amplification as amplification


class _FakeModels:
    def __init__(self, response=None, delay=0, error=None):
        self.response = response
        self.delay = delay
        self.error = error
        self.calls = []

    async def generate_content(self, **kwargs):
        self.calls.append(kwargs)
        if self.delay:
            await asyncio.sleep(self.delay)
        if self.error:
            raise self.error
        return self.response


class AmplificationServiceTests(unittest.IsolatedAsyncioTestCase):
    async def _run_with_fake(self, fake_models, text="a dark room"):
        original_client = amplification._client
        amplification._client = SimpleNamespace(aio=SimpleNamespace(models=fake_models))
        try:
            return await amplification.get_amplification_questions(text, "dream", {})
        finally:
            amplification._client = original_client

    def test_strict_parser_accepts_valid_schema(self):
        result = amplification.parse_amplification_result(
            '{"symbols_to_amplify":[{"symbol":"room","question":"What does this room evoke?"}]}'
        )
        self.assertEqual(result, [{"symbol": "room", "question": "What does this room evoke?"}])

    async def test_amplification_uses_minimal_bounded_config(self):
        fake = _FakeModels(
            SimpleNamespace(
                parsed={
                    "symbols_to_amplify": [
                        {"symbol": "room", "question": "What does this room evoke?"}
                    ]
                },
                text=None,
                candidates=[SimpleNamespace(finish_reason="STOP")],
            )
        )
        result = await self._run_with_fake(fake)

        self.assertEqual(result, [{"symbol": "room", "question": "What does this room evoke?"}])
        call = fake.calls[0]
        self.assertEqual(call["model"], "gemini-3.5-flash-lite")
        self.assertEqual(call["config"].max_output_tokens, 250)
        self.assertEqual(call["config"].http_options.timeout, 6500)
        self.assertIsNone(call["config"].temperature)

    async def test_timeout_uses_rule_fallback(self):
        fake = _FakeModels(delay=0.05)
        original_timeout = amplification.AMPLIFICATION_TIMEOUT_SECONDS
        amplification.AMPLIFICATION_TIMEOUT_SECONDS = 0.01
        try:
            result = await self._run_with_fake(fake, "a dark room")
        finally:
            amplification.AMPLIFICATION_TIMEOUT_SECONDS = original_timeout

        self.assertEqual(
            result,
            [{"symbol": "dark room", "question": "What does dark room feel like or remind you of?"}],
        )

    async def test_malformed_output_uses_rule_fallback(self):
        fake = _FakeModels(
            SimpleNamespace(parsed={"symbols_to_amplify": "wrong"}, text=None, candidates=[])
        )
        result = await self._run_with_fake(fake, "a room")
        self.assertEqual(result, [{"symbol": "room", "question": "What associations do you have with room?"}])

    async def test_provider_failure_uses_rule_fallback(self):
        result = await self._run_with_fake(_FakeModels(error=RuntimeError("unavailable")), "a room")
        self.assertEqual(result, [{"symbol": "room", "question": "What associations do you have with room?"}])

    def test_fallback_respects_known_symbols_and_limit(self):
        result = amplification._fallback_amplification_questions(
            "An angry man stood in a dark room while a quiet woman watched a snake.",
            {"dark room": "my childhood bedroom"},
        )
        self.assertEqual(len(result), 3)
        self.assertNotIn("dark room", {item["symbol"] for item in result})


if __name__ == "__main__":
    unittest.main()
