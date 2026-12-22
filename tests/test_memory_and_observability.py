"""Tests for PII redaction, structlog JSON logging, OTel observability, and SQLite FTS5 memory."""

from __future__ import annotations

import json
import os
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest
from google.adk.agents.context_cache_config import ContextCacheConfig
from google.adk.apps.app import EventsCompactionConfig
from google.adk.sessions import DatabaseSessionService

from sentinelpay_ops.memory import (
    AsyncMemoryConsolidator,
    PersistentMemoryStore,
    build_compaction_config,
    build_context_cache_config,
    create_adk_session_service,
)
from sentinelpay_ops.observability import (
    IntentOutcomeObservabilityPlugin,
    ObservabilityCollector,
    PiiRedactor,
    build_redaction_report,
    configure_structured_logging,
    get_logger,
    redact_payload,
    redact_text,
)


def test_pii_redactor_scrubs_all_financial_and_contact_patterns() -> None:
    synth_key = "AIza" + "SySynthTestRedact0123456789"
    raw = (
        "Originator verification: SYNTH-SSN: 000-12-3456, "
        "SYNTH-PAN: 4111-1111-1111-9999, "
        "SYNTH-ABA: 021000021 / ACCT-99044122, "
        "IBAN: GB29NWBK60161331926819, "
        "Email: payer.test@apexmeridian-synth.example, "
        f"Phone: +1-555-014-8820, Key: {synth_key}"
    )
    redacted, counts = redact_text(raw)

    for sensitive in (
        "000-12-3456",
        "4111-1111-1111-9999",
        "021000021",
        "ACCT-99044122",
        "GB29NWBK60161331926819",
        "payer.test@apexmeridian-synth.example",
        "+1-555-014-8820",
        synth_key,
    ):
        assert sensitive not in redacted

    assert "[REDACTED_SSN]" in redacted
    assert "[REDACTED_PAN]" in redacted
    assert "[REDACTED_ACCOUNT]" in redacted
    assert "[REDACTED_EMAIL]" in redacted
    assert "[REDACTED_PHONE]" in redacted
    assert "[REDACTED_API_KEY]" in redacted
    assert counts["ssn"] == 1
    assert counts["pan"] == 1
    assert counts["aba_account"] >= 3
    assert counts["email"] == 1
    assert counts["us_phone"] == 1
    assert counts["api_key"] == 1


def test_redact_payload_and_report_never_expose_raw_pii() -> None:
    synth_secret = "sk-" + "synthTestSecretValue998877"
    payload: dict[str, Any] = {
        "api_key": "opaque-secret-string",
        "nested": [{"ssn": "000-12-3456", "token": synth_secret}],
        "payer_contact": {"email": "analyst@apexmeridian-synth.example"},
    }
    clean, counts = redact_payload(payload)
    assert clean["api_key"] == "[REDACTED_API_KEY]"
    assert clean["nested"][0]["ssn"] == "[REDACTED_SSN]"
    assert clean["nested"][0]["token"] == "[REDACTED_API_KEY]"
    assert clean["payer_contact"]["email"] == "[REDACTED_EMAIL]"
    assert sum(counts.values()) == 4

    report = build_redaction_report("PAN 4111-1111-1111-9999 | SSN 000-12-3456")
    assert report.redactions_count == 2
    assert "4111-1111-1111-9999" not in report.sample_before_masked
    assert "000-12-3456" not in report.sample_before_masked
    assert "4111-1111-1111-9999" not in report.sample_after_redacted
    assert report.dlp_hook_mode == "local_regex"


def test_structured_logging_scrubs_pii_and_outputs_json(caplog: pytest.LogCaptureFixture) -> None:
    configure_structured_logging("INFO")
    logger = get_logger("sentinelpay_ops.test")
    with caplog.at_level("INFO"):
        logger.info(
            "test_pii_event",
            ssn="000-12-3456",
            email="payer.test@apexmeridian-synth.example",
            api_key="opaque-key-value",
        )
    lines = [rec.message for rec in caplog.records if "test_pii_event" in rec.message]
    assert lines, "Expected structured JSON log line in caplog"
    record = json.loads(lines[-1])
    assert record["event"] == "test_pii_event"
    assert record["ssn"] == "[REDACTED_SSN]"
    assert record["email"] == "[REDACTED_EMAIL]"
    assert record["api_key"] == "[REDACTED_API_KEY]"
    assert "000-12-3456" not in lines[-1]


def test_observability_collector_spans_and_intent_outcome() -> None:
    collector = ObservabilityCollector()
    trace_id = "trace-unit-01"

    with collector.start_trace_span(
        "sentinelpay.test_span",
        attributes={"account_id": "ACCT-99044122", "ssn": "000-12-3456"},
        trace_id=trace_id,
    ):
        intent_key = collector.record_intent(
            trace_id=trace_id,
            tool_name="validate_and_enrich_payment_alert",
            agent_name="alert_enrichment_agent",
            intent_summary="Enrich ACCT-99044122 with PAN 4111-1111-1111-9999",
            intended_args={"alert_id": "alert-wire-structuring-01", "api_key": "secret-val"},
        )
        collector.record_outcome(
            trace_id=trace_id,
            tool_name="validate_and_enrich_payment_alert",
            agent_name="alert_enrichment_agent",
            outcome_status="success",
            outcome_summary="Validated alert for ACCT-99044122",
            latency_ms=4.2,
            intent_key=intent_key,
        )

    spans = collector.get_spans(trace_id=trace_id)
    assert len(spans) == 1
    assert spans[0].name == "sentinelpay.test_span"
    assert spans[0].attributes["account_id"] == "[REDACTED_ACCOUNT]"
    assert spans[0].attributes["ssn"] == "[REDACTED_SSN]"

    logs = collector.get_intent_outcome_logs(trace_id=trace_id)
    assert len(logs) == 1
    assert "[REDACTED_PAN]" in logs[0].intent_summary
    assert logs[0].intended_args_redacted["api_key"] == "[REDACTED_API_KEY]"
    assert logs[0].outcome_status == "success"
    assert "[REDACTED_ACCOUNT]" in logs[0].outcome_summary


@pytest.mark.asyncio
async def test_intent_outcome_observability_plugin_callbacks() -> None:
    collector = ObservabilityCollector()
    plugin = IntentOutcomeObservabilityPlugin(collector=collector)
    assert plugin.name == "sentinelpay_intent_outcome_plugin"

    tool = SimpleNamespace(name="evaluate_bank_fraud_policy_rules")
    tool_ctx = SimpleNamespace(
        agent_name="policy_rules_evaluator",
        invocation_id="inv-123",
        function_call_id="fc-123",
        state={"trace_id": "trace-plugin-01"},
        session=SimpleNamespace(id="sess-plugin-01"),
    )
    await plugin.before_tool_callback(
        tool=tool,  # type: ignore[arg-type]
        tool_args={"alert_id": "alert-wire-structuring-01", "ssn": "000-12-3456"},
        tool_context=tool_ctx,  # type: ignore[arg-type]
    )
    await plugin.after_tool_callback(
        tool=tool,  # type: ignore[arg-type]
        tool_args={"alert_id": "alert-wire-structuring-01", "ssn": "000-12-3456"},
        tool_context=tool_ctx,  # type: ignore[arg-type]
        result={"status": "evaluated", "risk_score": 94},
    )
    agent = SimpleNamespace(name="policy_rules_evaluator")
    cb_ctx = SimpleNamespace(
        invocation_id="inv-123",
        state={"trace_id": "trace-plugin-01"},
        session=SimpleNamespace(id="sess-plugin-01"),
    )
    await plugin.after_agent_callback(
        agent=agent,  # type: ignore[arg-type]
        callback_context=cb_ctx,  # type: ignore[arg-type]
    )

    logs = collector.get_intent_outcome_logs(trace_id="trace-plugin-01")
    assert len(logs) == 1
    assert logs[0].intended_args_redacted["ssn"] == "[REDACTED_SSN]"
    assert logs[0].outcome_status == "success"

    spans = collector.get_spans(trace_id="trace-plugin-01")
    span_names = {s.name for s in spans}
    assert "tool.evaluate_bank_fraud_policy_rules" in span_names
    assert "agent.policy_rules_evaluator" in span_names


def test_persistent_memory_store_fts5_and_sliding_window_compaction(tmp_path: Path) -> None:
    db_path = tmp_path / "memory_test.db"
    store = PersistentMemoryStore(db_path, max_window_events=6, redactor=PiiRedactor())
    assert store.fts5_enabled is True

    # Save 7 memories so sliding-window compaction triggers automatically (threshold=6)
    for idx in range(7):
        store.save_memory(
            session_id="mem-sess-1",
            category="fraud_triage_disposition",
            content=(
                f"Event {idx}: Wire structuring alert-wire-structuring-01 for "
                "ACCT-99044122 and SSN 000-12-3456"
            ),
            metadata={"idx": idx, "email": "payer.test@apexmeridian-synth.example"},
            importance=0.8,
        )

    # Search with FTS5 including punctuation/special characters
    hits = store.search_memory("structuring: (wire)!", session_id="mem-sess-1")
    assert len(hits) >= 1
    for hit in hits:
        assert "000-12-3456" not in hit["content"]
        assert "ACCT-99044122" not in hit["content"]
        assert "[REDACTED_SSN]" in hit["content"]
        assert hit["metadata"]["email"] == "[REDACTED_EMAIL]"

    snapshot = store.get_memory_snapshot("mem-sess-1")
    assert snapshot["stats"]["compacted_entries"] > 0
    assert snapshot["stats"]["summaries_count"] >= 1
    assert len(snapshot["compaction_summaries"]) >= 1
    assert "Sliding-window compaction" in snapshot["compaction_summaries"][0]["summary_text"]


@pytest.mark.asyncio
async def test_async_memory_consolidator_and_adk_builders(tmp_path: Path) -> None:
    db_path = tmp_path / "async_mem.db"
    store = PersistentMemoryStore(db_path)
    consolidator = AsyncMemoryConsolidator(store=store)

    task = consolidator.consolidate_async(
        session_id="async-sess-1",
        category="hitl_decision",
        content="Approved freeze for ACCT-77412098 (PAN 4111-1111-1111-8888)",
        metadata={"trace_id": "trace-async-1"},
    )
    assert task in consolidator._tasks
    await consolidator.flush()

    memories = store.get_session_memories("async-sess-1")
    assert len(memories) == 1
    assert "4111-1111-1111-8888" not in memories[0]["content"]
    assert "[REDACTED_PAN]" in memories[0]["content"]

    env_before = dict(os.environ)
    fake_runtime_key = "AIza" + "SyFakeRuntimeCompactionKey01"
    compaction_cfg = build_compaction_config(
        model_name="gemini-4-hydrogen",
        api_key=fake_runtime_key,
    )
    assert isinstance(compaction_cfg, EventsCompactionConfig)
    assert os.environ == env_before

    cache_cfg = build_context_cache_config()
    assert isinstance(cache_cfg, ContextCacheConfig)

    session_svc = create_adk_session_service(db_path)
    assert isinstance(session_svc, DatabaseSessionService)
    assert str(session_svc.db_engine.url).startswith("sqlite+aiosqlite:///")
