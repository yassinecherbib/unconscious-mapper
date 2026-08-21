"""Deadline-bound, schema-constrained Gemini analysis service."""

import asyncio
import json
import logging
from time import perf_counter
from typing import Any
from uuid import UUID

from google import genai
from google.genai import types
from pydantic import ValidationError

from app.config import settings
from app.models import AnalysisFailure, AnalysisResult
from app.prompts.extractor import build_extractor_prompt

ANALYSIS_TIMEOUT_SECONDS = 30
ANALYSIS_REQUEST_TIMEOUT_MS = 29_000

_client: genai.Client | None = None
_logger = logging.getLogger("uvicorn.error")


def _get_client():
    global _client
    if _client is None:
        _client = genai.Client(api_key=settings.gemini_api_key)
    return _client


class AnalysisServiceError(Exception):
    def __init__(self, error: str, retryable: bool, message: str, category: str):
        super().__init__(message)
        self.failure = AnalysisFailure(error=error, retryable=retryable, message=message)
        self.category = category


def _safe_finish_reason(response: Any) -> str | None:
    try:
        reason = response.candidates[0].finish_reason
    except (AttributeError, IndexError, TypeError):
        return None
    return getattr(reason, "value", None) or getattr(reason, "name", None) or str(reason)


def _log_event(**fields: Any) -> None:
    _logger.info(json.dumps({"event": "ai_processing", **fields}, sort_keys=True))


def _provider_error(exc: Exception) -> AnalysisServiceError:
    status = getattr(exc, "status_code", None) or getattr(exc, "code", None)
    text = f"{type(exc).__name__} {exc}".upper()
    if status == 429 or "429" in text or "RESOURCE_EXHAUSTED" in text or "QUOTA" in text:
        return AnalysisServiceError(
            "rate_limited",
            True,
            "The free analysis quota is temporarily busy. Your entry is saved; please retry shortly.",
            "quota",
        )
    if status in {500, 502, 503, 504} or any(
        marker in text for marker in ("UNAVAILABLE", "CONNECTION", "NETWORK", "SERVERERROR")
    ):
        return AnalysisServiceError(
            "provider_unavailable",
            True,
            "The analysis service is temporarily unavailable. Your entry is saved and can be retried.",
            "provider_unavailable",
        )
    return AnalysisServiceError(
        "analysis_failed",
        True,
        "Analysis could not finish. Your entry is saved and can be retried.",
        "provider_error",
    )


def _is_uuid(value: str) -> bool:
    try:
        UUID(value)
        return True
    except (TypeError, ValueError, AttributeError):
        return False


def validate_analysis_result(
    result: AnalysisResult,
    entry_type: str,
    previous_entry_ids: set[str] | None = None,
) -> AnalysisResult:
    """Enforce cross-field rules that cannot be expressed in the response schema."""
    if entry_type == "dream" and result.lysis_assessment is None:
        raise ValueError("Dream analysis omitted lysis_assessment")

    allowed_previous_ids = {
        value for value in (previous_entry_ids or set()) if _is_uuid(value)
    }
    symbol_names = {symbol.name for symbol in result.symbols}
    archetype_names = {archetype.name for archetype in result.archetypes}

    return result.model_copy(
        update={
            "lysis_assessment": result.lysis_assessment if entry_type == "dream" else None,
            "connections_to_previous": [
                value
                for value in result.connections_to_previous
                if value in allowed_previous_ids and _is_uuid(value)
            ],
            "symbol_archetype_attributions": [
                item
                for item in result.symbol_archetype_attributions
                if item.symbol in symbol_names and item.archetype in archetype_names
            ],
        }
    )


def parse_analysis_result(
    raw_json: str,
    entry_type: str,
    previous_entry_ids: set[str] | None = None,
) -> AnalysisResult:
    result = AnalysisResult.model_validate_json(raw_json)
    return validate_analysis_result(result, entry_type, previous_entry_ids)


async def run_extraction(
    raw_text: str,
    entry_type: str,
    previous_entries_summary: str = "",
    personal_associations: str = "",
    previous_entry_ids: set[str] | None = None,
) -> AnalysisResult:
    prompt = build_extractor_prompt(
        raw_text,
        entry_type,
        previous_entries_summary,
        personal_associations=personal_associations,
    )
    started_at = perf_counter()
    finish_reason: str | None = None

    try:
        response = await asyncio.wait_for(
            _get_client().aio.models.generate_content(
                model=settings.analysis_model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=AnalysisResult,
                    max_output_tokens=1_800,
                    thinking_config=types.ThinkingConfig(thinking_level="low"),
                    http_options=types.HttpOptions(timeout=ANALYSIS_REQUEST_TIMEOUT_MS),
                ),
            ),
            timeout=ANALYSIS_TIMEOUT_SECONDS,
        )
        finish_reason = _safe_finish_reason(response)
        parsed = getattr(response, "parsed", None)
        if isinstance(parsed, AnalysisResult):
            result = parsed
        elif parsed is not None:
            result = AnalysisResult.model_validate(parsed)
        elif response.text:
            result = AnalysisResult.model_validate_json(response.text)
        else:
            raise ValueError("Model returned no structured result")

        result = validate_analysis_result(result, entry_type, previous_entry_ids)
        _log_event(
            stage="analysis",
            entry_type=entry_type,
            model=settings.analysis_model,
            latency_ms=round((perf_counter() - started_at) * 1000),
            finish_reason=finish_reason,
            outcome="success",
        )
        return result
    except asyncio.TimeoutError as exc:
        error = AnalysisServiceError(
            "analysis_timeout",
            True,
            "Analysis reached its time limit. Your entry is saved and can be retried.",
            "timeout",
        )
        _log_event(
            stage="analysis",
            entry_type=entry_type,
            model=settings.analysis_model,
            latency_ms=round((perf_counter() - started_at) * 1000),
            finish_reason=finish_reason,
            outcome="failure",
            error_category=error.category,
        )
        raise error from exc
    except (ValidationError, ValueError, TypeError) as exc:
        error = AnalysisServiceError(
            "invalid_output",
            True,
            "The analysis service returned an incomplete result. Your entry is saved and can be retried.",
            "invalid_output",
        )
        _log_event(
            stage="analysis",
            entry_type=entry_type,
            model=settings.analysis_model,
            latency_ms=round((perf_counter() - started_at) * 1000),
            finish_reason=finish_reason,
            outcome="failure",
            error_category=error.category,
        )
        raise error from exc
    except AnalysisServiceError:
        raise
    except Exception as exc:
        error = _provider_error(exc)
        _log_event(
            stage="analysis",
            entry_type=entry_type,
            model=settings.analysis_model,
            latency_ms=round((perf_counter() - started_at) * 1000),
            finish_reason=finish_reason,
            outcome="failure",
            error_category=error.category,
        )
        raise error from exc
