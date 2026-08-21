import asyncio
import json
import unittest
from types import SimpleNamespace

from pydantic import ValidationError

import app.services.analysis as analysis
from app.models import AnalysisResult
from app.prompts.extractor import build_extractor_prompt


PREVIOUS_ID = "78d70cb2-cbf7-4f6f-b656-d5292e1351dc"


def valid_payload(**overrides):
    payload = {
        "symbols": [
            {"name": "black dog", "category": "animal", "significance": "It blocks the path."}
        ],
        "archetypes": [
            {
                "name": "Shadow",
                "confidence": 0.8,
                "evidence": "The dog is feared and avoided.",
                "projection_status": "ambiguous",
            }
        ],
        "emotions": [{"name": "fear", "valence": -0.8, "intensity": 0.9}],
        "themes": ["avoidance"],
        "compensation_axis": "The dream counters conscious certainty with uncertainty.",
        "ego_strength_signal": 3,
        "lysis_assessment": "unresolved",
        "jungian_summary": "The dream presents an avoided shadow image at a threshold.",
        "connections_to_previous": [PREVIOUS_ID, "not-a-uuid"],
        "symbol_archetype_attributions": [
            {
                "symbol": "black dog",
                "archetype": "Shadow",
                "confidence": 0.8,
                "evidence": "The feared dog carries the shadow charge.",
            },
            {
                "symbol": "invented symbol",
                "archetype": "Shadow",
                "confidence": 0.2,
                "evidence": "Unsupported.",
            },
        ],
    }
    payload.update(overrides)
    return payload


class _FakeModels:
    def __init__(self, response=None, error=None, delay=0):
        self.response = response
        self.error = error
        self.delay = delay
        self.calls = []

    async def generate_content(self, **kwargs):
        self.calls.append(kwargs)
        if self.delay:
            await asyncio.sleep(self.delay)
        if self.error:
            raise self.error
        return self.response


class _RateLimitError(Exception):
    code = 429


class AnalysisValidationTests(unittest.TestCase):
    def test_valid_result_filters_unknown_references(self):
        result = analysis.parse_analysis_result(
            json.dumps(valid_payload()),
            "dream",
            {PREVIOUS_ID},
        )

        self.assertEqual(result.connections_to_previous, [PREVIOUS_ID])
        self.assertEqual(len(result.symbol_archetype_attributions), 1)

    def test_out_of_range_values_are_rejected(self):
        payload = valid_payload()
        payload["emotions"][0]["intensity"] = 1.2
        with self.assertRaises(ValidationError):
            analysis.parse_analysis_result(json.dumps(payload), "dream", set())

    def test_dream_requires_lysis(self):
        with self.assertRaises(ValueError):
            analysis.parse_analysis_result(
                json.dumps(valid_payload(lysis_assessment=None)),
                "dream",
                set(),
            )

    def test_non_dream_drops_dream_only_lysis(self):
        result = analysis.parse_analysis_result(
            json.dumps(valid_payload()),
            "meditation",
            set(),
        )
        self.assertIsNone(result.lysis_assessment)

    def test_meditation_and_psychedelic_regression_payloads_validate(self):
        for entry_type in ("meditation", "psychedelic"):
            with self.subTest(entry_type=entry_type):
                result = analysis.parse_analysis_result(
                    json.dumps(valid_payload(lysis_assessment=None)),
                    entry_type,
                    set(),
                )
                self.assertIsNone(result.lysis_assessment)
                self.assertEqual(result.ego_strength_signal, 3)

    def test_prompt_preserves_short_and_long_entry_boundaries(self):
        short_text = "A door."
        long_text = "water " * 700
        self.assertIn(short_text, build_extractor_prompt(short_text, "dream"))
        self.assertIn(long_text, build_extractor_prompt(long_text, "dream"))


class AnalysisProviderTests(unittest.IsolatedAsyncioTestCase):
    async def _run_with_fake(self, fake_models):
        original_client = analysis._client
        analysis._client = SimpleNamespace(aio=SimpleNamespace(models=fake_models))
        try:
            return await analysis.run_extraction("A black dog blocked a door.", "dream")
        finally:
            analysis._client = original_client

    async def test_valid_structured_response_uses_bounded_config(self):
        parsed = AnalysisResult.model_validate(valid_payload(connections_to_previous=[]))
        fake = _FakeModels(
            SimpleNamespace(
                parsed=parsed,
                text=None,
                candidates=[SimpleNamespace(finish_reason="STOP")],
            )
        )

        result = await self._run_with_fake(fake)

        self.assertEqual(result.symbols[0].name, "black dog")
        call = fake.calls[0]
        self.assertEqual(call["model"], "gemini-3.5-flash-lite")
        self.assertEqual(call["config"].max_output_tokens, 1800)
        self.assertIsNone(call["config"].temperature)
        self.assertEqual(call["config"].http_options.timeout, 29000)

    async def test_truncated_response_is_retryable_invalid_output(self):
        fake = _FakeModels(
            SimpleNamespace(
                parsed=None,
                text='{"symbols": [',
                candidates=[SimpleNamespace(finish_reason="MAX_TOKENS")],
            )
        )
        with self.assertRaises(analysis.AnalysisServiceError) as caught:
            await self._run_with_fake(fake)
        self.assertEqual(caught.exception.failure.error, "invalid_output")
        self.assertTrue(caught.exception.failure.retryable)

    async def test_empty_response_is_retryable_invalid_output(self):
        fake = _FakeModels(SimpleNamespace(parsed=None, text=None, candidates=[]))
        with self.assertRaises(analysis.AnalysisServiceError) as caught:
            await self._run_with_fake(fake)
        self.assertEqual(caught.exception.failure.error, "invalid_output")

    async def test_timeout_is_typed(self):
        fake = _FakeModels(delay=0.05)
        original_timeout = analysis.ANALYSIS_TIMEOUT_SECONDS
        analysis.ANALYSIS_TIMEOUT_SECONDS = 0.01
        try:
            with self.assertRaises(analysis.AnalysisServiceError) as caught:
                await self._run_with_fake(fake)
        finally:
            analysis.ANALYSIS_TIMEOUT_SECONDS = original_timeout
        self.assertEqual(caught.exception.failure.error, "analysis_timeout")

    async def test_rate_limit_is_typed(self):
        fake = _FakeModels(error=_RateLimitError("quota"))
        with self.assertRaises(analysis.AnalysisServiceError) as caught:
            await self._run_with_fake(fake)
        self.assertEqual(caught.exception.failure.error, "rate_limited")

    async def test_malformed_structured_response_is_typed(self):
        fake = _FakeModels(
            SimpleNamespace(
                parsed={"symbols": "wrong"},
                text=None,
                candidates=[SimpleNamespace(finish_reason="STOP")],
            )
        )
        with self.assertRaises(analysis.AnalysisServiceError) as caught:
            await self._run_with_fake(fake)
        self.assertEqual(caught.exception.failure.error, "invalid_output")


if __name__ == "__main__":
    unittest.main()
