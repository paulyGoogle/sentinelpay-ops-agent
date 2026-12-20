"""Observability package: structured logging, PII redaction, OpenTelemetry tracing, and ADK plugin."""

from __future__ import annotations

from sentinelpay_ops.observability.logging_config import configure_structured_logging, get_logger
from sentinelpay_ops.observability.pii_redactor import (
    PiiRedactor,
    build_redaction_report,
    get_redactor,
    redact_payload,
    redact_text,
)
from sentinelpay_ops.observability.plugin import IntentOutcomeObservabilityPlugin
from sentinelpay_ops.observability.tracing import ObservabilityCollector, get_collector

__all__ = [
    "IntentOutcomeObservabilityPlugin",
    "ObservabilityCollector",
    "PiiRedactor",
    "build_redaction_report",
    "configure_structured_logging",
    "get_collector",
    "get_logger",
    "get_redactor",
    "redact_payload",
    "redact_text",
]
