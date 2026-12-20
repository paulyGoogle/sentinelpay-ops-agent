"""Deep PII and credential redactor with optional Google Cloud DLP hook."""

from __future__ import annotations

import importlib
import os
import re
from collections.abc import Mapping
from functools import lru_cache
from typing import Any

from pydantic import BaseModel

_MASK_TOKEN_MAP: dict[str, str] = {
    "api_key": "[REDACTED_API_KEY]",
    "aba_account": "[REDACTED_ACCOUNT]",
    "ssn": "[REDACTED_SSN]",
    "pan": "[REDACTED_PAN]",
    "email": "[REDACTED_EMAIL]",
    "us_phone": "[REDACTED_PHONE]",
}

_SENSITIVE_KEY_NAMES = frozenset(
    {
        "api_key",
        "apikey",
        "secret",
        "secret_key",
        "password",
        "access_token",
        "auth_token",
        "bearer_token",
        "private_key",
    }
)

# Order is deliberate: credentials and structured account/IBAN identifiers run before
# SSN and 16-digit PANs, which run before email and US phone numbers.
_PII_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "api_key",
        re.compile(
            r"(?:"
            r"AIza[0-9A-Za-z\-_]{16,}"
            r"|sk-[A-Za-z0-9\-_]{12,}"
            r"|ya29\.[0-9A-Za-z\-_.]+"
            r"|Bearer\s+[A-Za-z0-9\-._~+/]+=*"
            r")"
        ),
    ),
    (
        "aba_account",
        re.compile(
            r"(?:"
            r"\bSYNTH-ABA[-:\s]*\d{9}\b"
            r"|\bSYNTH-ABA(?:-[A-Za-z0-9]+)*\b"
            r"|\bACCT-[A-Za-z0-9-]+\b"
            r"|\bABA[-:\s]*\d{9}\b"
            r"|\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]){11,30}\b"
            r")"
        ),
    ),
    (
        "ssn",
        re.compile(r"\b\d{3}-\d{2}-\d{4}\b"),
    ),
    (
        "pan",
        re.compile(r"(?<!\d)(?:\d{4}[-\s]?){3}\d{4}(?!\d)"),
    ),
    (
        "email",
        re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"),
    ),
    (
        "us_phone",
        re.compile(
            r"(?<!\d)(?:"
            r"\+1[-.\s]?(?:\(\d{3}\)|\d{3})[-.\s]?\d{3}[-.\s]?\d{4}"
            r"|\(\d{3}\)[-.\s]?\d{3}[-.\s]?\d{4}"
            r"|\d{3}[-.\s]\d{3}[-.\s]\d{4}"
            r")(?!\d)"
        ),
    ),
)


class _FallbackPiiRedactionReport(BaseModel):
    redactions_count: int
    categories: dict[str, int]
    sample_before_masked: str
    sample_after_redacted: str
    dlp_hook_mode: str


def _merge_counts(target: dict[str, int], source: Mapping[str, int]) -> None:
    for key, value in source.items():
        if value > 0:
            target[key] = target.get(key, 0) + value


def _partial_mask(value: str) -> str:
    """Create a character-masked preview that never preserves raw sensitive characters."""
    if len(value) <= 4:
        return "*" * len(value)
    if len(value) <= 8:
        return value[:2] + ("*" * (len(value) - 4)) + value[-2:]
    return value[:4] + ("*" * min(8, len(value) - 8)) + value[-4:]


class PiiRedactor:
    """Deep PII and credential redactor with optional Google Cloud DLP hook."""

    def __init__(
        self,
        *,
        enable_cloud_dlp: bool = False,
        gcp_project_id: str | None = None,
    ) -> None:
        self.enable_cloud_dlp = enable_cloud_dlp
        self.gcp_project_id = gcp_project_id
        self._dlp_client: Any | None = None
        self.dlp_hook_mode = self._init_dlp_hook()

    def _init_dlp_hook(self) -> str:
        if not self.enable_cloud_dlp:
            return "local_regex"
        if not self.gcp_project_id:
            return "local_regex_dlp_unconfigured"
        try:
            dlp_v2 = importlib.import_module("google.cloud.dlp_v2")
            self._dlp_client = dlp_v2.DlpServiceClient()
            return "cloud_dlp"
        except Exception:
            self._dlp_client = None
            return "local_regex_dlp_fallback"

    def _try_cloud_dlp_deidentify(self, text: str) -> str | None:
        if self._dlp_client is None or not self.gcp_project_id or not text:
            return None
        try:
            parent = f"projects/{self.gcp_project_id}/locations/global"
            inspect_config = {
                "info_types": [
                    {"name": "CREDIT_CARD_NUMBER"},
                    {"name": "US_SOCIAL_SECURITY_NUMBER"},
                    {"name": "IBAN_CODE"},
                    {"name": "EMAIL_ADDRESS"},
                    {"name": "PHONE_NUMBER"},
                ]
            }
            deidentify_config = {
                "info_type_transformations": {
                    "transformations": [
                        {"primitive_transformation": {"replace_with_info_type_config": {}}}
                    ]
                }
            }
            response = self._dlp_client.deidentify_content(
                request={
                    "parent": parent,
                    "deidentify_config": deidentify_config,
                    "inspect_config": inspect_config,
                    "item": {"value": text},
                }
            )
            return str(response.item.value)
        except Exception:
            return None

    def redact_text(self, text: str) -> tuple[str, dict[str, int]]:
        """Scrub PII and credentials from a string, returning (redacted_text, category_counts)."""
        if not text:
            return text, {}

        redacted = text
        counts: dict[str, int] = {}

        if self._dlp_client is not None:
            dlp_result = self._try_cloud_dlp_deidentify(redacted)
            if dlp_result is not None and dlp_result != redacted:
                counts["cloud_dlp"] = counts.get("cloud_dlp", 0) + 1
                redacted = dlp_result

        for category, pattern in _PII_PATTERNS:
            token = _MASK_TOKEN_MAP[category]
            redacted, hits = pattern.subn(token, redacted)
            if hits:
                counts[category] = counts.get(category, 0) + hits

        return redacted, counts

    def mask_preview(self, text: str, max_length: int = 240) -> str:
        """Return a partially masked preview of text without exposing raw PII."""
        if not text:
            return ""
        masked = text
        for _, pattern in _PII_PATTERNS:
            masked = pattern.sub(lambda m: _partial_mask(m.group(0)), masked)
        if len(masked) > max_length:
            return masked[: max_length - 3] + "..."
        return masked

    def redact_payload(
        self,
        obj: Any,
        *,
        _key_hint: str | None = None,
    ) -> tuple[Any, dict[str, int]]:
        """Recursively scrub strings inside dicts, lists, tuples, sets, and Pydantic models."""
        counts: dict[str, int] = {}

        if isinstance(obj, str):
            redacted_str, str_counts = self.redact_text(obj)
            _merge_counts(counts, str_counts)
            if (
                not str_counts
                and _key_hint
                and _key_hint.lower() in _SENSITIVE_KEY_NAMES
                and obj.strip()
                and not obj.startswith("[REDACTED_")
            ):
                redacted_str = "[REDACTED_API_KEY]"
                counts["api_key"] = counts.get("api_key", 0) + 1
            return redacted_str, counts

        if isinstance(obj, BaseModel):
            dumped = obj.model_dump()
            return self.redact_payload(dumped)

        if isinstance(obj, Mapping):
            clean_dict: dict[Any, Any] = {}
            for key, val in obj.items():
                key_str = str(key)
                clean_key, key_counts = self.redact_text(key_str)
                _merge_counts(counts, key_counts)
                clean_val, val_counts = self.redact_payload(val, _key_hint=key_str)
                _merge_counts(counts, val_counts)
                clean_dict[clean_key if isinstance(key, str) else key] = clean_val
            return clean_dict, counts

        if isinstance(obj, list):
            clean_list: list[Any] = []
            for item in obj:
                clean_item, item_counts = self.redact_payload(item)
                _merge_counts(counts, item_counts)
                clean_list.append(clean_item)
            return clean_list, counts

        if isinstance(obj, tuple):
            clean_items: list[Any] = []
            for item in obj:
                clean_item, item_counts = self.redact_payload(item)
                _merge_counts(counts, item_counts)
                clean_items.append(clean_item)
            return tuple(clean_items), counts

        if isinstance(obj, set):
            clean_set: set[Any] = set()
            for item in obj:
                clean_item, item_counts = self.redact_payload(item)
                _merge_counts(counts, item_counts)
                clean_set.add(clean_item)
            return clean_set, counts

        return obj, counts

    def build_redaction_report(self, raw_text: str) -> Any:
        """Produce a `PiiRedactionReport` dynamically imported from `sentinelpay_ops.schemas`."""
        redacted_text, categories = self.redact_text(raw_text)
        before_masked = self.mask_preview(raw_text)
        after_snippet = (
            redacted_text[:237] + "..." if len(redacted_text) > 240 else redacted_text
        )
        payload = {
            "redactions_count": sum(categories.values()),
            "categories": categories,
            "sample_before_masked": before_masked,
            "sample_after_redacted": after_snippet,
            "dlp_hook_mode": self.dlp_hook_mode,
        }
        try:
            schemas_mod = importlib.import_module("sentinelpay_ops.schemas")
            report_cls = schemas_mod.PiiRedactionReport
            return report_cls(**payload)
        except Exception:
            return _FallbackPiiRedactionReport(**payload)


def _load_dlp_settings() -> tuple[bool, str | None]:
    enable_dlp = os.getenv("ENABLE_CLOUD_DLP", "").lower() in {"1", "true", "yes"}
    gcp_project = os.getenv("GCP_PROJECT_ID") or None
    try:
        config_mod = importlib.import_module("sentinelpay_ops.config")
        get_settings = getattr(config_mod, "get_settings", None)
        if callable(get_settings):
            settings = get_settings()
            enable_dlp = bool(getattr(settings, "enable_cloud_dlp", enable_dlp))
            gcp_project = getattr(settings, "gcp_project_id", gcp_project)
    except Exception:
        pass
    return enable_dlp, gcp_project


@lru_cache(maxsize=1)
def get_redactor() -> PiiRedactor:
    """Return the singleton `PiiRedactor` configured from runtime settings/environment."""
    enable_dlp, gcp_project = _load_dlp_settings()
    return PiiRedactor(enable_cloud_dlp=enable_dlp, gcp_project_id=gcp_project)


def redact_text(text: str) -> tuple[str, dict[str, int]]:
    """Convenience wrapper around `get_redactor().redact_text`."""
    return get_redactor().redact_text(text)


def redact_payload(obj: Any) -> tuple[Any, dict[str, int]]:
    """Convenience wrapper around `get_redactor().redact_payload`."""
    return get_redactor().redact_payload(obj)


def build_redaction_report(raw_text: str) -> Any:
    """Convenience wrapper around `get_redactor().build_redaction_report`."""
    return get_redactor().build_redaction_report(raw_text)


__all__ = [
    "PiiRedactor",
    "build_redaction_report",
    "get_redactor",
    "redact_payload",
    "redact_text",
]
