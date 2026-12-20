"""OpenTelemetry tracing and Intent-vs-Outcome observability collector."""

from __future__ import annotations

import importlib
import json
import os
import threading
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from functools import lru_cache
from typing import Any

from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import ReadableSpan, TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor, SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
from opentelemetry.trace import Status, StatusCode
from pydantic import BaseModel

from sentinelpay_ops.observability.pii_redactor import get_redactor


class _FallbackSpanRecord(BaseModel):
    span_id: str
    parent_span_id: str | None = None
    name: str
    duration_ms: float
    attributes: dict[str, Any]
    status: str


class _FallbackIntentOutcomeLog(BaseModel):
    timestamp: str
    tool_name: str
    agent_name: str
    intent_summary: str
    intended_args_redacted: dict[str, Any]
    outcome_status: str
    outcome_summary: str
    latency_ms: float


def _resolve_schema_cls(cls_name: str, fallback: type[BaseModel]) -> type[BaseModel]:
    try:
        schemas_mod = importlib.import_module("sentinelpay_ops.schemas")
        resolved = getattr(schemas_mod, cls_name, None)
        if isinstance(resolved, type):
            return resolved
    except Exception:
        pass
    return fallback


def _sanitize_otel_attribute_value(val: Any) -> str | bool | int | float | list[str]:
    if isinstance(val, (str, bool, int, float)):
        return val
    if isinstance(val, (list, tuple)):
        return [str(item) for item in val]
    return json.dumps(val, default=str)


def _load_trace_settings() -> tuple[bool, str | None, str | None]:
    enable_cloud_trace = os.getenv("ENABLE_CLOUD_TRACE", "").lower() in {"1", "true", "yes"}
    gcp_project = os.getenv("GCP_PROJECT_ID") or None
    otlp_endpoint = os.getenv("OTEL_EXPORTER_OTLP_ENDPOINT") or None
    try:
        config_mod = importlib.import_module("sentinelpay_ops.config")
        get_settings = getattr(config_mod, "get_settings", None)
        if callable(get_settings):
            settings = get_settings()
            enable_cloud_trace = bool(getattr(settings, "enable_cloud_trace", enable_cloud_trace))
            gcp_project = getattr(settings, "gcp_project_id", gcp_project)
    except Exception:
        pass
    return enable_cloud_trace, gcp_project, otlp_endpoint


class ObservabilityCollector:
    """Thread-safe OpenTelemetry collector for SpanRecord and IntentOutcomeLog entries."""

    def __init__(
        self,
        *,
        service_name: str = "sentinelpay-ops-agent",
        enable_cloud_trace: bool = False,
        gcp_project_id: str | None = None,
        otlp_endpoint: str | None = None,
    ) -> None:
        self._lock = threading.RLock()
        self.service_name = service_name
        self.exporter = InMemorySpanExporter()
        self.provider = TracerProvider(
            resource=Resource.create({"service.name": service_name})
        )
        self.provider.add_span_processor(SimpleSpanProcessor(self.exporter))
        self.remote_exporter_mode = self._attach_optional_remote_exporters(
            enable_cloud_trace=enable_cloud_trace,
            gcp_project_id=gcp_project_id,
            otlp_endpoint=otlp_endpoint,
        )
        self.tracer = self.provider.get_tracer("sentinelpay_ops.observability", "0.1.0")

        self._synthetic_spans: list[tuple[str | None, dict[str, Any]]] = []
        self._pending_intents: dict[str, dict[str, Any]] = {}
        self._intent_outcome_logs: list[tuple[str | None, dict[str, Any]]] = []

    def _attach_optional_remote_exporters(
        self,
        *,
        enable_cloud_trace: bool,
        gcp_project_id: str | None,
        otlp_endpoint: str | None,
    ) -> str:
        modes: list[str] = ["in_memory"]
        if otlp_endpoint:
            try:
                otlp_mod = importlib.import_module(
                    "opentelemetry.exporter.otlp.proto.grpc.trace_exporter"
                )
                otlp_cls = otlp_mod.OTLPSpanExporter
                self.provider.add_span_processor(
                    BatchSpanProcessor(otlp_cls(endpoint=otlp_endpoint))
                )
                modes.append("otlp")
            except Exception:
                modes.append("otlp_unavailable")

        if enable_cloud_trace and gcp_project_id:
            try:
                gcp_trace_mod = importlib.import_module("opentelemetry.exporter.cloud_trace")
                gcp_cls = gcp_trace_mod.CloudTraceSpanExporter
                self.provider.add_span_processor(
                    BatchSpanProcessor(gcp_cls(project_id=gcp_project_id))
                )
                modes.append("cloud_trace")
            except Exception:
                modes.append("cloud_trace_unavailable")

        return "+".join(modes)

    @contextmanager
    def start_trace_span(
        self,
        name: str,
        attributes: dict[str, Any] | None = None,
        *,
        trace_id: str | None = None,
    ) -> Iterator[Any]:
        """Start an OpenTelemetry span with automatically PII-redacted attributes."""
        redactor = get_redactor()
        raw_attrs = dict(attributes or {})
        if trace_id:
            raw_attrs.setdefault("sentinelpay.trace_id", trace_id)
        redacted_attrs, _ = redactor.redact_payload(raw_attrs)
        otel_attrs = {
            str(k): _sanitize_otel_attribute_value(v) for k, v in redacted_attrs.items()
        }

        with self.tracer.start_as_current_span(name, attributes=otel_attrs) as span:
            try:
                yield span
                if span.is_recording():
                    span.set_status(Status(StatusCode.OK))
            except Exception as exc:
                if span.is_recording():
                    err_msg, _ = redactor.redact_text(str(exc))
                    span.set_status(Status(StatusCode.ERROR, err_msg))
                    span.record_exception(exc)
                raise

    def record_custom_span(
        self,
        *,
        name: str,
        duration_ms: float,
        attributes: dict[str, Any] | None = None,
        status: str = "OK",
        trace_id: str | None = None,
        parent_span_id: str | None = None,
        span_id: str | None = None,
    ) -> Any:
        """Record a pre-computed span (e.g. deterministic demo mode or HITL update)."""
        redactor = get_redactor()
        clean_attrs, _ = redactor.redact_payload(dict(attributes or {}))
        if trace_id:
            clean_attrs.setdefault("sentinelpay.trace_id", trace_id)
        payload = {
            "span_id": span_id or uuid.uuid4().hex[:16],
            "parent_span_id": parent_span_id,
            "name": name,
            "duration_ms": round(max(0.0, float(duration_ms)), 3),
            "attributes": clean_attrs,
            "status": status,
        }
        with self._lock:
            self._synthetic_spans.append((trace_id, payload))
        span_cls = _resolve_schema_cls("SpanRecord", _FallbackSpanRecord)
        return span_cls(**payload)

    def record_intent(
        self,
        *,
        tool_name: str,
        agent_name: str,
        intent_summary: str,
        intended_args: dict[str, Any] | None = None,
        trace_id: str | None = None,
        intent_key: str | None = None,
    ) -> str:
        """Record tool invocation intent prior to execution."""
        redactor = get_redactor()
        clean_summary, _ = redactor.redact_text(intent_summary)
        clean_args, _ = redactor.redact_payload(dict(intended_args or {}))
        key = intent_key or f"{trace_id or 'global'}:{agent_name}:{tool_name}:{uuid.uuid4().hex[:8]}"
        entry = {
            "timestamp": datetime.now(UTC).isoformat(),
            "tool_name": tool_name,
            "agent_name": agent_name,
            "intent_summary": clean_summary,
            "intended_args_redacted": clean_args if isinstance(clean_args, dict) else {"value": clean_args},
            "trace_id": trace_id,
        }
        with self._lock:
            self._pending_intents[key] = entry
        return key

    def record_outcome(
        self,
        *,
        tool_name: str,
        agent_name: str,
        outcome_status: str,
        outcome_summary: str,
        latency_ms: float,
        trace_id: str | None = None,
        intent_key: str | None = None,
        intended_args: dict[str, Any] | None = None,
        intent_summary: str | None = None,
    ) -> Any:
        """Record tool outcome and combine with prior intent into an IntentOutcomeLog."""
        redactor = get_redactor()
        with self._lock:
            pending = self._pending_intents.pop(intent_key, None) if intent_key else None

        if pending is not None:
            resolved_intent_summary = pending["intent_summary"]
            resolved_args = pending["intended_args_redacted"]
            resolved_timestamp = pending["timestamp"]
            resolved_trace_id = trace_id or pending.get("trace_id")
        else:
            resolved_intent_summary, _ = redactor.redact_text(
                intent_summary or f"Invoke {tool_name}"
            )
            clean_args, _ = redactor.redact_payload(dict(intended_args or {}))
            resolved_args = clean_args if isinstance(clean_args, dict) else {"value": clean_args}
            resolved_timestamp = datetime.now(UTC).isoformat()
            resolved_trace_id = trace_id

        clean_outcome_summary, _ = redactor.redact_text(outcome_summary)
        payload = {
            "timestamp": resolved_timestamp,
            "tool_name": tool_name,
            "agent_name": agent_name,
            "intent_summary": resolved_intent_summary,
            "intended_args_redacted": resolved_args,
            "outcome_status": outcome_status,
            "outcome_summary": clean_outcome_summary,
            "latency_ms": round(max(0.0, float(latency_ms)), 3),
        }
        with self._lock:
            self._intent_outcome_logs.append((resolved_trace_id, payload))

        log_cls = _resolve_schema_cls("IntentOutcomeLog", _FallbackIntentOutcomeLog)
        return log_cls(**payload)

    def _readable_span_to_payload(self, span: ReadableSpan) -> tuple[str, dict[str, Any]]:
        redactor = get_redactor()
        otel_trace_id = f"{span.context.trace_id:032x}"
        span_id = f"{span.context.span_id:016x}"
        parent_span_id = f"{span.parent.span_id:016x}" if span.parent else None
        duration_ms = 0.0
        if span.end_time is not None and span.start_time is not None:
            duration_ms = round(max(0.0, (span.end_time - span.start_time) / 1_000_000.0), 3)
        raw_attrs = dict(span.attributes or {})
        clean_attrs, _ = redactor.redact_payload(raw_attrs)
        status_name = span.status.status_code.name if span.status else "UNSET"
        status_str = "ERROR" if status_name == "ERROR" else "OK"
        return otel_trace_id, {
            "span_id": span_id,
            "parent_span_id": parent_span_id,
            "name": span.name,
            "duration_ms": duration_ms,
            "attributes": clean_attrs,
            "status": status_str,
        }

    def get_spans(self, trace_id: str | None = None) -> list[Any]:
        """Return finished OTel and custom `SpanRecord` entries, optionally filtered by trace_id."""
        span_cls = _resolve_schema_cls("SpanRecord", _FallbackSpanRecord)
        records: list[Any] = []

        with self._lock:
            finished = list(self.exporter.get_finished_spans())
            synthetic = list(self._synthetic_spans)

        for span in finished:
            otel_trace_id, payload = self._readable_span_to_payload(span)
            attrs = payload["attributes"]
            logical_trace_id = attrs.get("sentinelpay.trace_id") or attrs.get("trace_id")
            if trace_id is None or trace_id in {otel_trace_id, logical_trace_id}:
                records.append(span_cls(**payload))

        for syn_trace_id, payload in synthetic:
            if trace_id is None or syn_trace_id == trace_id:
                records.append(span_cls(**payload))

        return records

    def get_intent_outcome_logs(self, trace_id: str | None = None) -> list[Any]:
        """Return `IntentOutcomeLog` entries, optionally filtered by trace_id."""
        log_cls = _resolve_schema_cls("IntentOutcomeLog", _FallbackIntentOutcomeLog)
        with self._lock:
            items = list(self._intent_outcome_logs)
        return [
            log_cls(**payload)
            for log_trace_id, payload in items
            if trace_id is None or log_trace_id == trace_id
        ]

    def clear(self) -> None:
        """Clear recorded spans and intent-outcome logs (primarily for tests)."""
        with self._lock:
            self.exporter.clear()
            self._synthetic_spans.clear()
            self._pending_intents.clear()
            self._intent_outcome_logs.clear()


@lru_cache(maxsize=1)
def get_collector() -> ObservabilityCollector:
    """Return the process-wide `ObservabilityCollector` singleton."""
    enable_cloud_trace, gcp_project, otlp_endpoint = _load_trace_settings()
    return ObservabilityCollector(
        enable_cloud_trace=enable_cloud_trace,
        gcp_project_id=gcp_project,
        otlp_endpoint=otlp_endpoint,
    )


__all__ = [
    "ObservabilityCollector",
    "get_collector",
]
