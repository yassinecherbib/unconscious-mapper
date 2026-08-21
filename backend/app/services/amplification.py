"""Fast amplification question generation with a deterministic fallback."""

import asyncio
import json
import logging
import re
from time import perf_counter
from typing import Any

from google import genai
from google.genai import types

from app.config import settings
from app.models import AmplificationResult
from app.prompts.amplification import build_amplification_prompt, build_extractor_with_amplification

_client: genai.Client | None = None
_logger = logging.getLogger("uvicorn.error")


def _get_client():
    global _client
    if _client is None:
        _client = genai.Client(api_key=settings.gemini_api_key)
    return _client

AMPLIFICATION_MODEL = "gemini-3.5-flash-lite"
AMPLIFICATION_TIMEOUT_SECONDS = 7
AMPLIFICATION_REQUEST_TIMEOUT_MS = 6_500

_FALLBACK_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (
        re.compile(r"\b(?:angry|quiet|old|young|tall|dark|strange|unknown)\s+(?:man|woman|boy|girl|person|people)\b", re.I),
        "What comes to mind when you think about {symbol}?",
    ),
    (
        re.compile(r"\b(?:man|woman|boy|girl|mother|father|child|person|people)\b", re.I),
        "What is your immediate association with {symbol}?",
    ),
    (
        re.compile(r"\b(?:dark|empty|locked|hidden|strange|old)\s+(?:room|house|building|door|window)\b", re.I),
        "What does {symbol} feel like or remind you of?",
    ),
    (
        re.compile(r"\b(?:room|house|building|door|window|corridor|hallway)\b", re.I),
        "What associations do you have with {symbol}?",
    ),
    (
        re.compile(r"\b(?:dog|cat|snake|bird|horse|wolf|lion|spider|fish)\b", re.I),
        "What personal memories or feelings come up around {symbol}?",
    ),
)


def _log_event(**fields: Any) -> None:
    _logger.info(json.dumps({"event": "ai_processing", **fields}, sort_keys=True))


def parse_amplification_result(raw_json: str) -> list[dict[str, str]]:
    result = AmplificationResult.model_validate_json(raw_json)
    return [question.model_dump() for question in result.symbols_to_amplify]


def _fallback_amplification_questions(
    raw_text: str,
    known_personal_symbols: dict[str, str],
    limit: int = 3,
) -> list[dict[str, str]]:
    known = {symbol.lower().strip() for symbol in known_personal_symbols}
    questions: list[dict[str, str]] = []
    seen: set[str] = set()

    for pattern, question_template in _FALLBACK_PATTERNS:
        for match in pattern.finditer(raw_text):
            symbol = match.group(0).strip()
            key = symbol.lower()
            if key in seen or key in known or any(key in existing or existing in key for existing in seen):
                continue
            seen.add(key)
            questions.append({
                "symbol": symbol,
                "question": question_template.format(symbol=symbol),
            })
            if len(questions) >= limit:
                return questions

    return questions


def _fallback_with_log(
    category: str,
    raw_text: str,
    known_personal_symbols: dict[str, str],
    entry_type: str,
    started_at: float,
    finish_reason: str | None = None,
) -> list[dict[str, str]]:
    questions = _fallback_amplification_questions(raw_text, known_personal_symbols)
    _log_event(
        stage="amplification",
        entry_type=entry_type,
        model=AMPLIFICATION_MODEL,
        latency_ms=round((perf_counter() - started_at) * 1000),
        finish_reason=finish_reason,
        outcome="fallback",
        error_category=category,
        question_count=len(questions),
    )
    return questions


async def get_amplification_questions(
    raw_text: str,
    entry_type: str,
    known_personal_symbols: dict[str, str],
) -> list[dict[str, str]]:
    prompt = build_amplification_prompt(raw_text, entry_type, known_personal_symbols)
    started_at = perf_counter()
    finish_reason: str | None = None

    try:
        response = await asyncio.wait_for(
            _get_client().aio.models.generate_content(
                model=AMPLIFICATION_MODEL,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=AmplificationResult,
                    max_output_tokens=250,
                    thinking_config=types.ThinkingConfig(thinking_level="minimal"),
                    http_options=types.HttpOptions(timeout=AMPLIFICATION_REQUEST_TIMEOUT_MS),
                ),
            ),
            timeout=AMPLIFICATION_TIMEOUT_SECONDS,
        )
        try:
            reason = response.candidates[0].finish_reason
            finish_reason = getattr(reason, "value", None) or getattr(reason, "name", None) or str(reason)
        except (AttributeError, IndexError, TypeError):
            finish_reason = None

        parsed = getattr(response, "parsed", None)
        if isinstance(parsed, AmplificationResult):
            questions = [item.model_dump() for item in parsed.symbols_to_amplify]
        elif parsed is not None:
            questions = [
                item.model_dump()
                for item in AmplificationResult.model_validate(parsed).symbols_to_amplify
            ]
        elif response.text:
            questions = parse_amplification_result(response.text)
        else:
            return _fallback_with_log(
                "empty_output", raw_text, known_personal_symbols, entry_type, started_at, finish_reason
            )

        _log_event(
            stage="amplification",
            entry_type=entry_type,
            model=AMPLIFICATION_MODEL,
            latency_ms=round((perf_counter() - started_at) * 1000),
            finish_reason=finish_reason,
            outcome="success",
            question_count=len(questions),
        )
        return questions
    except asyncio.TimeoutError:
        return _fallback_with_log(
            "timeout", raw_text, known_personal_symbols, entry_type, started_at, finish_reason
        )
    except Exception:
        return _fallback_with_log(
            "invalid_or_provider_error",
            raw_text,
            known_personal_symbols,
            entry_type,
            started_at,
            finish_reason,
        )


def format_personal_associations(answers: dict[str, str]) -> str:
    return build_extractor_with_amplification("", answers)
