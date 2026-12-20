"""ADK 2.17.1 Intent-vs-Outcome observability plugin."""

from __future__ import annotations

import json
import threading
import time
from typing import Any

from google.adk.agents.base_agent import BaseAgent
from google.adk.agents.callback_context import CallbackContext
from google.adk.plugins.base_plugin import BasePlugin
from google.adk.tools.base_tool import BaseTool
from google.adk.tools.tool_context import ToolContext
from google.genai import types

from sentinelpay_ops.observability.logging_config import get_logger
from sentinelpay_ops.observability.pii_redactor import get_redactor
from sentinelpay_ops.observability.tracing import ObservabilityCollector, get_collector

_logger = get_logger("sentinelpay_ops.observability.plugin")


def _extract_trace_id(context: Any) -> str | None:
    state = getattr(context, "state", None)
    if state is not None and hasattr(state, "get"):
        trace_id = state.get("trace_id")
        if trace_id:
            return str(trace_id)
    for attr in ("run_id", "invocation_id"):
        val = getattr(context, attr, None)
        if val:
            return str(val)
    return None


def _extract_session_id(context: Any) -> str | None:
    session = getattr(context, "session", None)
    if session is not None:
        sid = getattr(session, "id", None)
        if sid:
            return str(sid)
    return None


def _summarize_result(result: Any) -> tuple[str, str]:
    if isinstance(result, dict):
        status_raw = str(result.get("status", "")).upper()
        if status_raw == "ERROR":
            status = "error"
        elif status_raw == "PENDING_CONFIRMATION":
            status = "pending_confirmation"
        else:
            status = "success"
        summary_text = json.dumps(result, default=str)
    else:
        status = "success"
        summary_text = str(result)

    if len(summary_text) > 280:
        summary_text = summary_text[:277] + "..."
    return status, summary_text


class IntentOutcomeObservabilityPlugin(BasePlugin):
    """ADK plugin recording tool Intent in before_tool and Outcome + OTel spans in after_tool/after_agent."""

    def __init__(self, collector: ObservabilityCollector | None = None) -> None:
        super().__init__(name="sentinelpay_intent_outcome_plugin")
        self._collector = collector
        self._lock = threading.Lock()
        self._inflight: dict[str, tuple[str, float]] = {}

    @property
    def collector(self) -> ObservabilityCollector:
        return self._collector if self._collector is not None else get_collector()

    def _call_key(self, tool_name: str, tool_context: ToolContext) -> str:
        invocation_id = getattr(tool_context, "invocation_id", None) or "inv"
        call_id = getattr(tool_context, "function_call_id", None) or tool_name
        return f"{invocation_id}:{tool_name}:{call_id}"

    async def before_tool_callback(
        self,
        *,
        tool: BaseTool,
        tool_args: dict[str, Any],
        tool_context: ToolContext,
    ) -> dict[str, Any] | None:
        tool_name = getattr(tool, "name", tool.__class__.__name__)
        agent_name = getattr(tool_context, "agent_name", None) or "unknown_agent"
        trace_id = _extract_trace_id(tool_context)
        redactor = get_redactor()
        redacted_args, _ = redactor.redact_payload(tool_args)
        intent_summary = f"Agent '{agent_name}' intends to execute tool '{tool_name}'"

        intent_key = self.collector.record_intent(
            tool_name=tool_name,
            agent_name=agent_name,
            intent_summary=intent_summary,
            intended_args=redacted_args if isinstance(redacted_args, dict) else {"args": redacted_args},
            trace_id=trace_id,
        )
        call_key = self._call_key(tool_name, tool_context)
        with self._lock:
            self._inflight[call_key] = (intent_key, time.perf_counter())

        _logger.info(
            "tool_intent",
            tool_name=tool_name,
            agent_name=agent_name,
            trace_id=trace_id,
            session_id=_extract_session_id(tool_context),
            intended_args=redacted_args,
        )
        return None

    async def after_tool_callback(
        self,
        *,
        tool: BaseTool,
        tool_args: dict[str, Any],
        tool_context: ToolContext,
        result: dict[str, Any],
    ) -> dict[str, Any] | None:
        tool_name = getattr(tool, "name", tool.__class__.__name__)
        agent_name = getattr(tool_context, "agent_name", None) or "unknown_agent"
        trace_id = _extract_trace_id(tool_context)
        call_key = self._call_key(tool_name, tool_context)

        with self._lock:
            entry = self._inflight.pop(call_key, None)

        if entry is not None:
            intent_key, started_at = entry
            latency_ms = max(0.0, (time.perf_counter() - started_at) * 1000.0)
        else:
            intent_key = None
            latency_ms = 0.0

        outcome_status, raw_outcome_summary = _summarize_result(result)
        redactor = get_redactor()
        redacted_outcome_summary, _ = redactor.redact_text(raw_outcome_summary)
        redacted_args, _ = redactor.redact_payload(tool_args)

        self.collector.record_outcome(
            tool_name=tool_name,
            agent_name=agent_name,
            outcome_status=outcome_status,
            outcome_summary=redacted_outcome_summary,
            latency_ms=latency_ms,
            trace_id=trace_id,
            intent_key=intent_key,
            intended_args=redacted_args if isinstance(redacted_args, dict) else {"args": redacted_args},
        )

        with self.collector.start_trace_span(
            f"tool.{tool_name}",
            attributes={
                "agent.name": agent_name,
                "tool.name": tool_name,
                "tool.outcome_status": outcome_status,
                "tool.latency_ms": round(latency_ms, 3),
                "session.id": _extract_session_id(tool_context) or "",
            },
            trace_id=trace_id,
        ):
            pass

        _logger.info(
            "tool_outcome",
            tool_name=tool_name,
            agent_name=agent_name,
            outcome_status=outcome_status,
            latency_ms=round(latency_ms, 3),
            trace_id=trace_id,
        )
        return None

    async def after_agent_callback(
        self,
        *,
        agent: BaseAgent,
        callback_context: CallbackContext,
    ) -> types.Content | None:
        agent_name = getattr(agent, "name", agent.__class__.__name__)
        trace_id = _extract_trace_id(callback_context)
        session_id = _extract_session_id(callback_context)

        with self.collector.start_trace_span(
            f"agent.{agent_name}",
            attributes={
                "agent.name": agent_name,
                "session.id": session_id or "",
                "invocation.id": str(getattr(callback_context, "invocation_id", "") or ""),
            },
            trace_id=trace_id,
        ):
            pass

        _logger.info(
            "agent_completed",
            agent_name=agent_name,
            trace_id=trace_id,
            session_id=session_id,
        )
        return None


__all__ = ["IntentOutcomeObservabilityPlugin"]
