import asyncio
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from pydantic import ValidationError

from fastapi import BackgroundTasks

from app.api.entries import (
    AmplifyBody,
    EntryCreate,
    _clean_personal_associations,
    _relevant_saved_associations,
    amplify_entry,
    create_entry,
)
import app.api.entries as entries_module
from app.models import AnalysisResult, Symbol
from app.services.analysis import AnalysisServiceError


class _Result:
    def __init__(self, data):
        self.data = data


class _EntriesTable:
    def __init__(self, entry):
        self.entry = entry
        self.operations = []

    def select(self, *args):
        self.operations.append(("select", args))
        return self

    def eq(self, *args):
        self.operations.append(("eq", args))
        return self

    def maybe_single(self):
        self.operations.append(("maybe_single", ()))
        return self

    def execute(self):
        self.operations.append(("execute", ()))
        return _Result(self.entry)


class _Db:
    def __init__(self, entry):
        self.entries_table = _EntriesTable(entry)
        self.table_calls = []
        self.rpc_calls = []

    def table(self, name):
        self.table_calls.append(name)
        if name != "entries":
            raise AssertionError(f"unexpected table call: {name}")
        return self.entries_table

    def rpc(self, *args):
        self.rpc_calls.append(args)
        raise AssertionError("idempotent amplify should not call rpc")


class _CreateEntriesTable:
    def insert(self, payload):
        self.payload = payload
        return self

    def execute(self):
        return _Result([{"id": "entry-1", **self.payload}])


class _PersonalSymbolsTable:
    def select(self, *args):
        return self

    def eq(self, *args):
        return self

    def execute(self):
        return _Result([])


class _CreateDb:
    def __init__(self):
        self.entries = _CreateEntriesTable()
        self.personal_symbols = _PersonalSymbolsTable()

    def table(self, name):
        if name == "entries":
            return self.entries
        if name == "personal_symbols":
            return self.personal_symbols
        raise AssertionError(f"unexpected table call: {name}")


class _NoopBuilder:
    def __getattr__(self, name):
        return lambda *args, **kwargs: self


class _NoopDb:
    def table(self, *args, **kwargs):
        return _NoopBuilder()

    def rpc(self, *args, **kwargs):
        return _NoopBuilder()


class EntryRouteTests(unittest.TestCase):
    def setUp(self):
        self.original_require_consent = entries_module._require_ai_consent
        self.original_check_rate_limit = entries_module.check_rate_limit
        self.original_check_rate_limit_v2 = entries_module.check_rate_limit_v2

        async def allow_consent(*args, **kwargs):
            return None

        async def allow_request(*args, **kwargs):
            return None

        entries_module._require_ai_consent = allow_consent
        entries_module.check_rate_limit = allow_request
        entries_module.check_rate_limit_v2 = allow_request

    def tearDown(self):
        entries_module._require_ai_consent = self.original_require_consent
        entries_module.check_rate_limit = self.original_check_rate_limit
        entries_module.check_rate_limit_v2 = self.original_check_rate_limit_v2

    def test_clean_personal_associations_drops_blank_answers(self):
        self.assertEqual(
            _clean_personal_associations({
                " one male ": " disappointed ",
                "one female": " ",
                "": "ignored",
            }),
            {"one male": "disappointed"},
        )

    def test_entry_length_boundary_preserves_near_5000_character_dreams(self):
        self.assertEqual(len(EntryCreate(raw_text="x" * 5000, entry_type="dream").raw_text), 5000)
        with self.assertRaises(ValidationError):
            EntryCreate(raw_text="x" * 5001, entry_type="dream")

    def test_retry_recovers_only_relevant_saved_associations(self):
        rows = [
            {"symbol": "black dog", "meaning": "my father's depression"},
            {"symbol": "ocean", "meaning": "freedom"},
        ]
        self.assertEqual(
            _relevant_saved_associations("The BLACK DOG returned.", rows),
            {"black dog": "my father's depression"},
        )

    def test_amplify_returns_existing_successful_analysis_without_side_effects(self):
        entry = {
            "id": "entry-1",
            "user_id": "user-1",
            "raw_text": "dream text",
            "entry_type": "dream",
            "analysis": {"jungian_summary": "already complete"},
            "created_at": "2026-05-26T00:00:00Z",
        }
        db = _Db(entry)
        body = AmplifyBody(entry_id="entry-1", personal_associations={"symbol": "meaning"})

        result = asyncio.run(
            amplify_entry(
                body,
                BackgroundTasks(),
                user=SimpleNamespace(id="user-1"),
                db=db,
            )
        )

        self.assertEqual(result, entry)
        self.assertEqual(db.table_calls, ["entries"])
        self.assertEqual(db.rpc_calls, [])

    def test_create_entry_returns_entry_id_when_amplification_fails(self):
        async def failing_amplification(*args, **kwargs):
            raise RuntimeError("model unavailable")

        original = entries_module.get_amplification_questions
        entries_module.get_amplification_questions = failing_amplification
        try:
            result = asyncio.run(
                create_entry(
                    EntryCreate(raw_text="dream text", entry_type="dream"),
                    user=SimpleNamespace(id="user-create-fallback"),
                    db=_CreateDb(),
                )
            )
        finally:
            entries_module.get_amplification_questions = original

        self.assertEqual(result, {"entry_id": "entry-1", "amplification_questions": []})

    def test_failed_analysis_stops_all_downstream_work(self):
        entry = {
            "id": "entry-failure",
            "user_id": "user-failure",
            "raw_text": "A door would not open.",
            "entry_type": "dream",
            "analysis": None,
            "created_at": "2026-08-22T00:00:00Z",
        }
        failure = AnalysisServiceError(
            "analysis_timeout",
            True,
            "Analysis reached its time limit. Your entry is saved and can be retried.",
            "timeout",
        )
        failed_entry = {**entry, "analysis": failure.failure.model_dump()}
        background = BackgroundTasks()

        with (
            patch.object(entries_module, "_fetch_entry", AsyncMock(return_value=entry)),
            patch.object(
                entries_module,
                "execute_async",
                AsyncMock(side_effect=[_Result([]), _Result([])]),
            ),
            patch.object(entries_module, "run_extraction", AsyncMock(side_effect=failure)),
            patch.object(entries_module, "_store_failure", AsyncMock(return_value=failed_entry)) as store,
            patch.object(entries_module, "upsert_edges", AsyncMock()) as edges,
            patch.object(entries_module, "check_and_unlock", AsyncMock()) as unlock,
        ):
            result = asyncio.run(
                amplify_entry(
                    AmplifyBody(entry_id=entry["id"]),
                    background,
                    user=SimpleNamespace(id=entry["user_id"]),
                    db=_NoopDb(),
                )
            )

        self.assertEqual(result, failed_entry)
        store.assert_awaited_once()
        edges.assert_not_awaited()
        unlock.assert_not_awaited()
        self.assertEqual(len(background.tasks), 0)

    def test_successful_retry_finalizes_and_schedules_downstream_once(self):
        raw_entry = {
            "id": "entry-success",
            "user_id": "user-success",
            "raw_text": "I held my ground before a black dog.",
            "entry_type": "dream",
            "analysis": {"error": "analysis_timeout", "retryable": True, "message": "Retry."},
            "created_at": "2026-08-22T00:00:00Z",
        }
        analysis = AnalysisResult(
            symbols=[Symbol(name="black dog", category="animal", significance="A feared threshold figure.")],
            archetypes=[],
            emotions=[],
            themes=["confrontation"],
            compensation_axis="The dream tests conscious agency.",
            ego_strength_signal=4,
            lysis_assessment="ambiguous",
            jungian_summary="The dream ego begins to hold a boundary before feared material.",
            connections_to_previous=[],
        )
        successful_entry = {**raw_entry, "analysis": analysis.model_dump()}
        first_background = BackgroundTasks()
        second_background = BackgroundTasks()

        with (
            patch.object(
                entries_module,
                "_fetch_entry",
                AsyncMock(side_effect=[raw_entry, successful_entry, successful_entry]),
            ),
            patch.object(
                entries_module,
                "execute_async",
                AsyncMock(
                    side_effect=[
                        _Result([]),
                        _Result([]),
                        _Result([{"finalized": True, "entry_count": 1}]),
                    ]
                ),
            ) as execute,
            patch.object(entries_module, "run_extraction", AsyncMock(return_value=analysis)) as extract,
            patch.object(entries_module, "upsert_edges", AsyncMock()) as edges,
            patch.object(entries_module, "check_and_unlock", AsyncMock(return_value=False)) as unlock,
        ):
            first = asyncio.run(
                amplify_entry(
                    AmplifyBody(entry_id=raw_entry["id"]),
                    first_background,
                    user=SimpleNamespace(id=raw_entry["user_id"]),
                    db=_NoopDb(),
                )
            )
            second = asyncio.run(
                amplify_entry(
                    AmplifyBody(entry_id=raw_entry["id"]),
                    second_background,
                    user=SimpleNamespace(id=raw_entry["user_id"]),
                    db=_NoopDb(),
                )
            )

        self.assertEqual(first, successful_entry)
        self.assertEqual(second, successful_entry)
        extract.assert_awaited_once()
        edges.assert_awaited_once()
        unlock.assert_awaited_once()
        self.assertEqual(execute.await_count, 3)
        self.assertEqual(len(first_background.tasks), 2)
        self.assertEqual(len(second_background.tasks), 0)


if __name__ == "__main__":
    unittest.main()
