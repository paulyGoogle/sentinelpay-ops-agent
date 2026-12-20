"""Structured JSON logging via structlog with automatic PII redaction."""

from __future__ import annotations

import logging
import sys
from typing import Any

import structlog
from structlog.types import EventDict, WrappedLogger

from sentinelpay_ops.observability.pii_redactor import get_redactor

_CONFIGURED: bool = False


def _pii_redaction_processor(
    _logger: WrappedLogger,
    _method_name: str,
    event_dict: EventDict,
) -> EventDict:
    """Automatically redact PII and credentials across all structured log fields."""
    redactor = get_redactor()
    clean_dict, redaction_counts = redactor.redact_payload(dict(event_dict))
    if redaction_counts:
        clean_dict["pii_redacted_categories"] = redaction_counts
    return clean_dict


def configure_structured_logging(level: str = "INFO") -> None:
    """Configure structlog JSON logging with automatic PII scrubbing."""
    global _CONFIGURED
    numeric_level = getattr(logging, level.upper(), logging.INFO)

    root_logger = logging.getLogger()
    root_logger.setLevel(numeric_level)
    if not _CONFIGURED:
        if not root_logger.handlers:
            handler = logging.StreamHandler(sys.stdout)
            handler.setFormatter(logging.Formatter("%(message)s"))
            root_logger.addHandler(handler)

        structlog.configure(
            processors=[
                structlog.contextvars.merge_contextvars,
                structlog.stdlib.add_log_level,
                structlog.stdlib.add_logger_name,
                structlog.processors.TimeStamper(fmt="iso", utc=True),
                _pii_redaction_processor,
                structlog.processors.StackInfoRenderer(),
                structlog.processors.format_exc_info,
                structlog.processors.JSONRenderer(),
            ],
            wrapper_class=structlog.stdlib.BoundLogger,
            logger_factory=structlog.stdlib.LoggerFactory(),
            cache_logger_on_first_use=True,
        )
        _CONFIGURED = True


def get_logger(name: str = "sentinelpay_ops") -> Any:
    """Return a configured structlog JSON logger."""
    if not _CONFIGURED:
        configure_structured_logging()
    return structlog.get_logger(name)


__all__ = [
    "configure_structured_logging",
    "get_logger",
]
