"""Two-step entry creation, amplification, and retry-safe analysis finalization."""

import json
import logging
from datetime import datetime, timezone
from time import perf_counter
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, Field
from supabase import Client

from app.config import settings
from app.db_utils import execute_async
from app.dependencies import check_rate_limit, check_rate_limit_v2, get_current_user, get_db_client
from app.models import AnalysisFailure
from app.services.amplification import format_personal_associations, get_amplification_questions
from app.services.analysis import AnalysisServiceError, run_extraction
from app.services.complexes import detect_and_store_complexes
from app.services.edges import upsert_edges
from app.services.integration import run_integration_risk
from app.services.longitudinal import maybe_run_longitudinal
from app.services.unlock import check_and_unlock

router = APIRouter()
_logger = logging.getLogger("uvicorn.error")

AI_CONSENT_VERSION = "google-free-tier-2026-08-22"


def _log_event(stage: str, started_at: float, **fields: Any) -> None:
    _logger.info(
        json.dumps(
            {
                "event": "entry_processing",
                "stage": stage,
                "latency_ms": round((perf_counter() - started_at) * 1000),
                **fields,
            },
            sort_keys=True,
        )
    )


class EntryCreate(BaseModel):
    raw_text: str = Field(..., min_length=1, max_length=5000)
    entry_type: str = Field(..., pattern="^(dream|psychedelic|meditation)$")


class AmplifyBody(BaseModel):
    entry_id: str
    personal_associations: dict[str, str] = Field(default_factory=dict)


class ConsentAccept(BaseModel):
    version: str


def _clean_personal_associations(answers: dict[str, str]) -> dict[str, str]:
    return {
        str(symbol).strip(): str(meaning).strip()
        for symbol, meaning in answers.items()
        if str(symbol).strip() and str(meaning).strip()
    }


def _build_previous_summary(entries: list[dict]) -> str:
    lines = []
    for entry in entries:
        analysis = entry.get("analysis")
        if isinstance(analysis, dict) and analysis.get("jungian_summary"):
            lines.append(f"Entry {entry['id']}: {analysis['jungian_summary']}")
    return "\n".join(lines)


def _relevant_saved_associations(raw_text: str, rows: list[dict]) -> dict[str, str]:
    lowered_text = raw_text.casefold()
    return {
        str(row["symbol"]): str(row["meaning"])
        for row in rows
        if row.get("symbol")
        and row.get("meaning")
        and str(row["symbol"]).casefold() in lowered_text
    }


def _rpc_row(data: Any) -> dict:
    if isinstance(data, list) and data:
        return data[0] if isinstance(data[0], dict) else {}
    return data if isinstance(data, dict) else {}


async def _consent_status(user_id: str, db: Client) -> dict[str, Any]:
    result = await execute_async(
        db.table("profiles")
        .select("ai_processing_consent_at, ai_processing_consent_version")
        .eq("id", user_id)
        .maybe_single()
    )
    profile = result.data or {}
    return {
        "consented": bool(profile.get("ai_processing_consent_at"))
        and profile.get("ai_processing_consent_version") == AI_CONSENT_VERSION,
        "version": AI_CONSENT_VERSION,
        "accepted_at": profile.get("ai_processing_consent_at"),
    }


async def _require_ai_consent(user_id: str, db: Client) -> None:
    status = await _consent_status(user_id, db)
    if not status["consented"]:
        raise HTTPException(
            status_code=428,
            detail={
                "code": "ai_consent_required",
                "message": "Accept the AI processing disclosure before submitting an entry.",
                "version": AI_CONSENT_VERSION,
            },
        )


async def _fetch_entry(entry_id: str, user_id: str, db: Client) -> dict:
    result = await execute_async(
        db.table("entries").select("*").eq("id", entry_id).eq("user_id", user_id).maybe_single()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="Entry not found")
    return result.data


async def _store_failure(
    entry_id: str,
    user_id: str,
    failure: AnalysisFailure,
    db: Client,
) -> dict:
    await execute_async(
        db.rpc(
            "store_entry_analysis_failure",
            {
                "p_user_id": user_id,
                "p_entry_id": entry_id,
                "p_failure": failure.model_dump(),
            },
        )
    )
    return await _fetch_entry(entry_id, user_id, db)


async def _run_complex_detection_background(user_id: str, db: Client) -> None:
    started_at = perf_counter()
    try:
        await detect_and_store_complexes(user_id, db)
        outcome = "success"
    except Exception:
        outcome = "failure"
    _log_event("complex_detection_background", started_at, outcome=outcome)


async def _run_longitudinal_background(user_id: str, db: Client) -> None:
    started_at = perf_counter()
    try:
        await maybe_run_longitudinal(user_id, db)
        outcome = "success"
    except Exception:
        outcome = "failure"
    _log_event("longitudinal_background", started_at, outcome=outcome)


async def _run_integration_background(
    entry_id: str,
    user_id: str,
    raw_text: str,
    entry_type: str,
    analysis: dict,
    db: Client,
) -> None:
    started_at = perf_counter()
    try:
        risk = await run_integration_risk(
            raw_text=raw_text,
            entry_type=entry_type,
            jungian_summary=analysis.get("jungian_summary", ""),
            ego_strength_signal=analysis.get("ego_strength_signal"),
            user_id=user_id,
            db=db,
        )
        if risk:
            await execute_async(
                db.rpc(
                    "attach_entry_integration_risk",
                    {
                        "p_user_id": user_id,
                        "p_entry_id": entry_id,
                        "p_risk": risk,
                    },
                )
            )
        outcome = "success"
    except Exception:
        outcome = "failure"
    _log_event("integration_background", started_at, entry_id=entry_id, entry_type=entry_type, outcome=outcome)


@router.get("/ai-consent")
async def get_ai_consent(
    user=Depends(get_current_user),
    db: Client = Depends(get_db_client),
):
    return await _consent_status(user.id, db)


@router.post("/ai-consent")
async def accept_ai_consent(
    body: ConsentAccept,
    user=Depends(get_current_user),
    db: Client = Depends(get_db_client),
):
    if body.version != AI_CONSENT_VERSION:
        raise HTTPException(status_code=409, detail="The disclosure has changed. Please review it again.")
    accepted_at = datetime.now(timezone.utc).isoformat()
    result = await execute_async(
        db.table("profiles")
        .update(
            {
                "ai_processing_consent_at": accepted_at,
                "ai_processing_consent_version": AI_CONSENT_VERSION,
            }
        )
        .eq("id", user.id)
    )
    if not result.data:
        raise HTTPException(status_code=500, detail="Could not save AI processing consent")
    return {"consented": True, "version": AI_CONSENT_VERSION, "accepted_at": accepted_at}


@router.post("", status_code=201)
async def create_entry(
    body: EntryCreate,
    user=Depends(get_current_user),
    db: Client = Depends(get_db_client),
):
    request_started_at = perf_counter()
    await _require_ai_consent(user.id, db)
    await check_rate_limit(user.id, db)

    insert_result = await execute_async(
        db.table("entries").insert(
            {
                "user_id": user.id,
                "raw_text": body.raw_text,
                "entry_type": body.entry_type,
                "analysis": None,
            }
        )
    )
    if not insert_result.data:
        raise HTTPException(status_code=500, detail="Failed to create entry")

    entry_id = insert_result.data[0]["id"]
    known_result = await execute_async(
        db.table("personal_symbols").select("symbol, meaning").eq("user_id", user.id)
    )
    try:
        questions = await get_amplification_questions(
            body.raw_text,
            body.entry_type,
            {row["symbol"]: row["meaning"] for row in known_result.data or []},
        )
    except Exception:
        questions = []
        _log_event(
            "amplification",
            request_started_at,
            entry_id=entry_id,
            entry_type=body.entry_type,
            model=settings.analysis_model,
            outcome="fallback",
            error_category="unexpected",
        )
    _log_event(
        "create_entry",
        request_started_at,
        entry_id=entry_id,
        entry_type=body.entry_type,
        model=settings.analysis_model,
        outcome="success",
    )
    return {"entry_id": entry_id, "amplification_questions": questions}


@router.post("/amplify", status_code=200)
async def amplify_entry(
    body: AmplifyBody,
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
    db: Client = Depends(get_db_client),
):
    request_started_at = perf_counter()
    await _require_ai_consent(user.id, db)
    await check_rate_limit_v2(user.id, "amplify", db)

    entry = await _fetch_entry(body.entry_id, user.id, db)
    entry_id = entry["id"]
    raw_text = entry["raw_text"]
    entry_type = entry["entry_type"]
    existing_analysis = entry.get("analysis")
    if isinstance(existing_analysis, dict) and not existing_analysis.get("error"):
        _log_event("amplify_idempotent", request_started_at, entry_id=entry_id, entry_type=entry_type)
        return entry

    previous_result = await execute_async(
        db.table("entries")
        .select("id, analysis")
        .eq("user_id", user.id)
        .neq("id", entry_id)
        .order("created_at", desc=True)
        .limit(5)
    )
    previous_entries = previous_result.data or []
    previous_entry_ids = {str(item["id"]) for item in previous_entries}

    saved_result = await execute_async(
        db.table("personal_symbols").select("symbol, meaning").eq("user_id", user.id)
    )
    associations = _relevant_saved_associations(raw_text, saved_result.data or [])
    current_associations = _clean_personal_associations(body.personal_associations)
    if current_associations:
        rows = [
            {"user_id": user.id, "symbol": symbol, "meaning": meaning}
            for symbol, meaning in current_associations.items()
        ]
        await execute_async(
            db.table("personal_symbols").upsert(rows, on_conflict="user_id,symbol")
        )
        associations.update(current_associations)

    try:
        result = await run_extraction(
            raw_text=raw_text,
            entry_type=entry_type,
            previous_entries_summary=_build_previous_summary(previous_entries),
            personal_associations=format_personal_associations(associations),
            previous_entry_ids=previous_entry_ids,
        )
    except AnalysisServiceError as exc:
        failed_entry = await _store_failure(entry_id, user.id, exc.failure, db)
        _log_event(
            "amplify_entry",
            request_started_at,
            entry_id=entry_id,
            entry_type=entry_type,
            model=settings.analysis_model,
            outcome="failure",
            error_category=exc.category,
        )
        return failed_entry
    except Exception:
        failure = AnalysisFailure(
            error="analysis_failed",
            retryable=True,
            message="Analysis could not finish. Your entry is saved and can be retried.",
        )
        failed_entry = await _store_failure(entry_id, user.id, failure, db)
        _log_event(
            "amplify_entry",
            request_started_at,
            entry_id=entry_id,
            entry_type=entry_type,
            model=settings.analysis_model,
            outcome="failure",
            error_category="unexpected",
        )
        return failed_entry

    analysis = result.model_dump()
    finalize_result = await execute_async(
        db.rpc(
            "finalize_entry_analysis",
            {
                "p_user_id": user.id,
                "p_entry_id": entry_id,
                "p_analysis": analysis,
            },
        )
    )
    finalize_data = _rpc_row(finalize_result.data)
    entry = await _fetch_entry(entry_id, user.id, db)
    if not finalize_data.get("finalized"):
        _log_event("amplify_race_return", request_started_at, entry_id=entry_id, entry_type=entry_type)
        return entry

    await upsert_edges(
        user_id=user.id,
        entry_id=entry_id,
        symbol_names=[symbol.name for symbol in result.symbols],
        emotions=analysis.get("emotions", []),
        db=db,
    )
    try:
        await check_and_unlock(user.id, db)
    except Exception:
        _log_event("unlock_check", request_started_at, entry_id=entry_id, outcome="failure")

    entry_count = int(finalize_data.get("entry_count") or 1)
    background_tasks.add_task(
        _run_integration_background,
        entry_id,
        user.id,
        raw_text,
        entry_type,
        analysis,
        db,
    )
    if entry_count % 7 == 0:
        background_tasks.add_task(_run_complex_detection_background, user.id, db)
    background_tasks.add_task(_run_longitudinal_background, user.id, db)

    _log_event(
        "amplify_entry",
        request_started_at,
        entry_id=entry_id,
        entry_type=entry_type,
        model=settings.analysis_model,
        outcome="success",
    )
    return entry


@router.get("")
async def list_entries(
    user=Depends(get_current_user),
    db: Client = Depends(get_db_client),
):
    result = await execute_async(
        db.table("entries")
        .select("id, entry_type, raw_text, analysis, created_at")
        .eq("user_id", user.id)
        .order("created_at", desc=True)
    )
    return result.data or []


@router.get("/unlock/progress")
async def unlock_progress(
    user=Depends(get_current_user),
    db: Client = Depends(get_db_client),
):
    from app.services.unlock import get_unlock_progress

    return await get_unlock_progress(user.id, db)


@router.get("/{entry_id}")
async def get_entry(
    entry_id: str,
    user=Depends(get_current_user),
    db: Client = Depends(get_db_client),
):
    return await _fetch_entry(entry_id, user.id, db)
