"""Configuration, model catalog, Secret Manager lookup, and ephemeral runtime key vault."""

from __future__ import annotations

import os
import threading
from datetime import UTC, datetime
from functools import lru_cache
from pathlib import Path
from typing import Any

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

MODEL_CATALOG: list[dict[str, Any]] = [
    {
        "id": "gemini-4-hydrogen",
        "label": "Gemini 4 Hydrogen (Default Fast)",
        "tier": "fast",
        "description": (
            "Fast Gemini 4 intelligence for payment alert triage, PII routing, "
            "and parallel fraud/watchlist screening."
        ),
        "context_window": 1_048_576,
    },
    {
        "id": "gemini-3.8-flash",
        "label": "Gemini 3.8 Flash",
        "tier": "fast",
        "description": (
            "Stable Flash model for autonomous agents, structured tool calling, "
            "and payment rail rules."
        ),
        "context_window": 1_048_576,
    },
    {
        "id": "gemini-3.5-flash-lite",
        "label": "Gemini 3.5 Flash-Lite",
        "tier": "fast",
        "description": (
            "Fastest, lowest-cost model for ultra-low-latency alert routing "
            "and high-throughput screening."
        ),
        "context_window": 1_048_576,
    },
    {
        "id": "gemini-3.6-flash",
        "label": "Gemini 3.6 Flash",
        "tier": "fast",
        "description": (
            "Balanced Flash model for fast multimodal parsing and everyday "
            "agentic workflows."
        ),
        "context_window": 1_048_576,
    },
    {
        "id": "gemini-4-neon",
        "label": "Gemini 4 Neon (Default Reasoning)",
        "tier": "reasoning",
        "description": (
            "Frontier-level Gemini 4 reasoning with fast end-to-end fraud "
            "disposition and SAR synthesis."
        ),
        "context_window": 1_048_576,
    },
    {
        "id": "gemini-4-carbon",
        "label": "Gemini 4 Carbon (Frontier Max)",
        "tier": "reasoning",
        "description": (
            "Strongest Gemini 4 reasoning model for complex multi-rail AML "
            "correlation, security auditing, and financial crime synthesis."
        ),
        "context_window": 1_048_576,
    },
    {
        "id": "gemini-4-argon",
        "label": "Gemini 4 Argon (Efficient Reasoning)",
        "tier": "reasoning",
        "description": (
            "Efficient Gemini 4 frontier reasoning model with faster responses "
            "and lower token spend per turn than Carbon."
        ),
        "context_window": 1_048_576,
    },
    {
        "id": "gemini-3.1-pro-preview",
        "label": "Gemini 3.1 Pro (Preview)",
        "tier": "reasoning",
        "description": (
            "Gemini 3.1 Pro preview reasoning model (replaces shut-down "
            "Gemini 3 Pro Preview)."
        ),
        "context_window": 1_048_576,
    },
]

DEFAULT_FAST_MODEL = "gemini-4-hydrogen"
DEFAULT_PRO_MODEL = "gemini-4-neon"


def _resolve_default_data_dir() -> Path:
    """Resolve the repository data directory reliably across cwd and editable installs."""
    repo_root_candidate = Path(__file__).resolve().parents[2] / "data"
    if repo_root_candidate.exists():
        return repo_root_candidate
    cwd_candidate = Path.cwd() / "data"
    if cwd_candidate.exists():
        return cwd_candidate
    return repo_root_candidate


def _mask_key(api_key: str | None) -> str | None:
    """Return a masked representation showing at most the last 4 characters."""
    if not api_key:
        return None
    stripped = api_key.strip()
    if not stripped:
        return None
    if len(stripped) <= 4:
        return "••••"
    return f"••••{stripped[-4:]}"


class SecretManagerProvider:
    """Reads API secrets from Google Cloud Secret Manager with safe env-var fallback.

    Never logs, prints, or persists secret values.
    """

    def __init__(
        self,
        project_id: str | None = None,
        secret_name: str = "gemini-api-key",
    ) -> None:
        self.project_id = (project_id or "").strip() or None
        self.secret_name = secret_name

    def get_secret(self, secret_name: str | None = None) -> str | None:
        """Retrieve secret from GCP Secret Manager when project_id is set, else env vars."""
        target_name = (secret_name or self.secret_name).strip()

        if self.project_id and target_name:
            try:
                from google.cloud import secretmanager

                client = secretmanager.SecretManagerServiceClient()
                resource_name = (
                    f"projects/{self.project_id}/secrets/{target_name}/versions/latest"
                )
                response = client.access_secret_version(
                    request={"name": resource_name},
                    timeout=2.0,
                )
                secret_value = response.payload.data.decode("utf-8").strip()
                if secret_value:
                    return secret_value
            except Exception:
                # Safely fall back to environment variables without exposing secret details.
                pass

        for env_name in ("GEMINI_API_KEY", "GOOGLE_API_KEY"):
            env_val = os.environ.get(env_name, "").strip()
            if env_val and not env_val.startswith("your-"):
                return env_val

        return None

    def __repr__(self) -> str:
        return (
            f"SecretManagerProvider(project_id={self.project_id!r}, "
            f"secret_name={self.secret_name!r})"
        )


class RuntimeKeyVault:
    """Thread-safe ephemeral in-memory vault for per-session runtime keys and model choices.

    Keys are kept strictly in process memory and are NEVER written to disk or logs.
    """

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._sessions: dict[str, dict[str, Any]] = {}

    def set_config(
        self,
        session_id: str,
        *,
        api_key: str | None = None,
        clear_api_key: bool = False,
        fast_model: str | None = None,
        pro_model: str | None = None,
        prefer_live: bool | None = None,
    ) -> dict[str, Any]:
        """Update ephemeral runtime configuration for a session and return public status."""
        with self._lock:
            entry = dict(
                self._sessions.get(
                    session_id,
                    {
                        "api_key": None,
                        "fast_model": DEFAULT_FAST_MODEL,
                        "pro_model": DEFAULT_PRO_MODEL,
                        "prefer_live": None,
                        "updated_at": datetime.now(UTC).isoformat(),
                    },
                )
            )

            if clear_api_key:
                entry["api_key"] = None
                if prefer_live is None:
                    entry["prefer_live"] = False
            elif api_key is not None:
                cleaned_key = api_key.strip()
                if cleaned_key:
                    entry["api_key"] = cleaned_key
                    if prefer_live is None:
                        entry["prefer_live"] = True

            if fast_model is not None and fast_model.strip():
                entry["fast_model"] = fast_model.strip()

            if pro_model is not None and pro_model.strip():
                entry["pro_model"] = pro_model.strip()

            if prefer_live is not None:
                entry["prefer_live"] = prefer_live

            entry["updated_at"] = datetime.now(UTC).isoformat()
            self._sessions[session_id] = entry

            return self.get_public_status(session_id)

    def get_api_key(
        self,
        session_id: str,
        header_override: str | None = None,
    ) -> str | None:
        """Return header override if present, otherwise the session's ephemeral API key."""
        if header_override is not None and header_override.strip():
            return header_override.strip()

        with self._lock:
            entry = self._sessions.get(session_id)
            if not entry:
                return None
            return entry.get("api_key")

    def get_prefer_live(self, session_id: str) -> bool | None:
        """Return explicit live/demo preference for a session if configured."""
        with self._lock:
            entry = self._sessions.get(session_id)
            if not entry:
                return None
            return entry.get("prefer_live")

    def get_public_status(self, session_id: str) -> dict[str, Any]:
        """Return sanitized runtime config status with masked key (never raw key)."""
        with self._lock:
            entry = self._sessions.get(session_id, {})
            raw_key: str | None = entry.get("api_key")
            has_runtime_key = bool(raw_key)
            prefer_live = entry.get("prefer_live")
            is_live = has_runtime_key and (prefer_live is not False)
            return {
                "mode": "live" if is_live else "demo",
                "fast_model": entry.get("fast_model") or DEFAULT_FAST_MODEL,
                "pro_model": entry.get("pro_model") or DEFAULT_PRO_MODEL,
                "has_runtime_key": has_runtime_key,
                "masked_key": _mask_key(raw_key),
            }

    def clear_session(self, session_id: str) -> None:
        """Remove all ephemeral state for the given session."""
        with self._lock:
            self._sessions.pop(session_id, None)

    def __repr__(self) -> str:
        with self._lock:
            return f"RuntimeKeyVault(active_sessions={len(self._sessions)})"


runtime_vault = RuntimeKeyVault()


class Settings(BaseSettings):
    """Application settings loaded from environment with safe defaults."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )

    app_name: str = "sentinelpay_ops"
    display_name: str = "SentinelPay Ops"
    data_dir: Path = Field(default_factory=_resolve_default_data_dir)
    db_path: Path | None = None
    default_fast_model: str = DEFAULT_FAST_MODEL
    default_pro_model: str = DEFAULT_PRO_MODEL
    gcp_project_id: str | None = None
    secret_name: str = "gemini-api-key"
    enable_cloud_dlp: bool = False
    enable_model_armor: bool = False
    enable_cloud_trace: bool = False
    compaction_interval: int = 4
    compaction_token_threshold: int = 12000

    @model_validator(mode="after")
    def _finalize_paths(self) -> Settings:
        if not self.gcp_project_id:
            env_project = os.environ.get("GCP_PROJECT_ID") or os.environ.get(
                "GOOGLE_CLOUD_PROJECT"
            )
            if env_project:
                self.gcp_project_id = env_project.strip() or None

        self.data_dir = Path(self.data_dir)
        if self.db_path is None:
            self.db_path = self.data_dir / "sentinelpay_ops.db"
        else:
            self.db_path = Path(self.db_path)
        return self

    def resolve_api_key(
        self,
        session_id: str | None = None,
        header_override: str | None = None,
    ) -> str | None:
        """Resolve an API key from header override, runtime vault, Secret Manager, or env."""
        if header_override is not None and header_override.strip():
            return header_override.strip()

        if session_id:
            vault_key = runtime_vault.get_api_key(session_id)
            if vault_key:
                if runtime_vault.get_prefer_live(session_id) is False:
                    return None
                return vault_key
            if runtime_vault.get_prefer_live(session_id) is False:
                return None

        provider = SecretManagerProvider(
            project_id=self.gcp_project_id,
            secret_name=self.secret_name,
        )
        return provider.get_secret()


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached application Settings instance."""
    return Settings()
