"""Top-level ADK module exports (`root_agent` and `app`) for `adk web` / `adk run` / `adk eval`."""

from sentinelpay_ops.agents.orchestrator import build_adk_app
from sentinelpay_ops.config import get_settings

_settings = get_settings()

app = build_adk_app(
    fast_model=_settings.default_fast_model,
    pro_model=_settings.default_pro_model,
)
root_agent = app.root_agent

__all__ = ["app", "root_agent"]
