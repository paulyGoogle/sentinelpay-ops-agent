"""FastAPI REST endpoints for SentinelPay Ops."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Header, HTTPException, Query

from sentinelpay_ops.agents.orchestrator import get_orchestrator
from sentinelpay_ops.config import MODEL_CATALOG, get_settings, runtime_vault
from sentinelpay_ops.schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    HitlDecisionRequest,
    HitlDecisionResponse,
    ModelCatalogEntry,
    RuntimeConfigRequest,
    RuntimeConfigStatus,
    ScenarioItem,
)

router = APIRouter(prefix="/api", tags=["sentinelpay-ops"])


@router.get("/health")
async def get_health(
    session_id: str = Query(default="default-session"),
) -> dict[str, Any]:
    """Return service health and active session execution mode."""
    settings = get_settings()
    status = runtime_vault.get_public_status(session_id)
    return {
        "status": "ok",
        "app": settings.app_name,
        "app_name": settings.app_name,
        "display_name": settings.display_name,
        "mode": status["mode"],
        "fast_model": status["fast_model"],
        "pro_model": status["pro_model"],
        "version": "0.1.0",
    }


@router.get("/models", response_model=list[ModelCatalogEntry])
async def get_models() -> list[ModelCatalogEntry]:
    """Return the selectable Gemini model catalog across fast and reasoning tiers."""
    return [ModelCatalogEntry(**entry) for entry in MODEL_CATALOG]


@router.post("/runtime-config", response_model=RuntimeConfigStatus)
async def update_runtime_config(req: RuntimeConfigRequest) -> RuntimeConfigStatus:
    """Update ephemeral in-memory Gemini API key and model preferences for a session."""
    status = runtime_vault.set_config(
        req.session_id,
        api_key=req.api_key,
        clear_api_key=req.clear_api_key,
        fast_model=req.fast_model,
        pro_model=req.pro_model,
        prefer_live=req.prefer_live,
    )
    return RuntimeConfigStatus(
        mode=status["mode"],
        fast_model=status["fast_model"],
        pro_model=status["pro_model"],
        has_runtime_key=status["has_runtime_key"],
        masked_key=status["masked_key"],
    )


@router.get("/scenarios", response_model=list[ScenarioItem])
async def get_scenarios() -> list[ScenarioItem]:
    """Return pre-seeded synthetic FSI payment fraud and AML scenarios."""
    orchestrator = get_orchestrator()
    return orchestrator.list_scenarios()


@router.post("/analyze", response_model=AnalyzeResponse)
async def analyze_payment_alert(
    req: AnalyzeRequest,
    x_gemini_api_key: str | None = Header(default=None, alias="X-Gemini-Api-Key"),
) -> AnalyzeResponse:
    """Run multi-agent payment rail anomaly triage, sanctions screening, and HITL gating."""
    orchestrator = get_orchestrator()
    return await orchestrator.analyze(req, header_api_key=x_gemini_api_key)


@router.post("/hitl/{request_id}/decide", response_model=HitlDecisionResponse)
async def decide_hitl_request(
    request_id: str,
    decision: HitlDecisionRequest,
) -> HitlDecisionResponse:
    """Approve or reject a pending HITL confirmation gate for account freeze or SAR escalation."""
    orchestrator = get_orchestrator()
    try:
        return await orchestrator.decide_hitl(request_id, decision)
    except KeyError as exc:
        raise HTTPException(
            status_code=404,
            detail=f"HITL request '{request_id}' not found.",
        ) from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.get("/memory")
async def get_memory(
    session_id: str = Query(default="default-session"),
    q: str | None = Query(default=None),
) -> dict[str, Any]:
    """Return sliding-window compaction summaries, FTS5 memories, and async job status."""
    orchestrator = get_orchestrator()
    return orchestrator.get_memory_state(session_id, query=q)


@router.get("/traces")
async def get_traces(
    trace_id: str | None = Query(default=None),
) -> dict[str, Any]:
    """Return OpenTelemetry span records and Intent-vs-Outcome audit logs."""
    orchestrator = get_orchestrator()
    return orchestrator.get_traces(trace_id=trace_id)
