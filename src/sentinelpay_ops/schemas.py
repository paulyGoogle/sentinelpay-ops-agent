"""Shared Pydantic v2 contracts and strict tool I/O schemas for SentinelPay Ops."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

# ---------------------------------------------------------------------------
# 16 Shared Cross-App Contract Models (per adk_contracts.md)
# ---------------------------------------------------------------------------


class ToolErrorRecovery(BaseModel):
    """Structured error recovery payload returned by tools on validation or lookup failure."""

    model_config = ConfigDict(extra="forbid")

    status: Literal["error"] = "error"
    error_code: str
    message: str
    recovery_instructions: str
    valid_options: list[str] = Field(default_factory=list)


class ModelCatalogEntry(BaseModel):
    """Metadata describing a selectable Gemini model in the UI/API."""

    id: str
    label: str
    tier: Literal["fast", "reasoning"]
    description: str
    context_window: int


class RuntimeConfigRequest(BaseModel):
    """Request payload for configuring per-session runtime API key and model preferences."""

    session_id: str = "default-session"
    api_key: str | None = None
    clear_api_key: bool = False
    fast_model: str | None = None
    pro_model: str | None = None
    prefer_live: bool | None = None


class RuntimeConfigStatus(BaseModel):
    """Public runtime configuration state returned to the UI (never exposes raw secrets)."""

    mode: Literal["demo", "live"]
    fast_model: str
    pro_model: str
    has_runtime_key: bool
    masked_key: str | None = None


class ScenarioItem(BaseModel):
    """Synthetic scenario fixture displayed in the UI scenario picker."""

    id: str
    title: str
    category: str
    severity: str
    summary: str
    payload: dict[str, Any] = Field(default_factory=dict)


class AgentStepTrace(BaseModel):
    """Execution trace summary for an individual agent stage."""

    agent_name: str
    role: str
    model: str
    tier: str
    status: str
    latency_ms: float
    summary: str
    tools_called: list[str] = Field(default_factory=list)


class PolicyCheckItem(BaseModel):
    """Individual guardrail or policy check outcome."""

    rule: str
    passed: bool
    detail: str


class GuardrailReport(BaseModel):
    """Combined input/output guardrail and self-evaluation report."""

    passed: bool
    policy_checks: list[PolicyCheckItem] = Field(default_factory=list)
    self_eval_score: float
    self_eval_verdict: str
    blocked_reasons: list[str] = Field(default_factory=list)


class PiiRedactionReport(BaseModel):
    """Summary of PII redaction detections and masking counts."""

    redactions_count: int
    categories: dict[str, int] = Field(default_factory=dict)
    sample_before_masked: str
    sample_after_redacted: str
    dlp_hook_mode: str


class HitlRequest(BaseModel):
    """Human-in-the-loop confirmation gate payload."""

    request_id: str
    status: Literal["PENDING_CONFIRMATION", "APPROVED_AND_EXECUTED", "REJECTED"]
    action_name: str
    risk_level: Literal["HIGH", "CRITICAL"]
    hint: str
    payload: dict[str, Any] = Field(default_factory=dict)
    created_at: str


class HitlDecisionRequest(BaseModel):
    """Reviewer decision submitted to approve or reject a HITL-gated tool action."""

    approved: bool
    reviewer_note: str = ""
    reviewer_role: str = "FSI TAM Reviewer"


class HitlDecisionResponse(BaseModel):
    """Outcome of a HITL confirmation decision including audit trail and updated spans."""

    request_id: str
    status: Literal["APPROVED_AND_EXECUTED", "REJECTED"]
    result: dict[str, Any] = Field(default_factory=dict)
    audit_log_entry: dict[str, Any] = Field(default_factory=dict)
    updated_spans: list[dict[str, Any]] = Field(default_factory=list)


class SpanRecord(BaseModel):
    """OpenTelemetry span snapshot serialized for trace inspection."""

    span_id: str
    parent_span_id: str | None = None
    name: str
    duration_ms: float
    attributes: dict[str, Any] = Field(default_factory=dict)
    status: str


class IntentOutcomeLog(BaseModel):
    """Structured Intent vs Outcome telemetry record captured per tool invocation."""

    timestamp: str
    tool_name: str
    agent_name: str
    intent_summary: str
    intended_args_redacted: dict[str, Any] = Field(default_factory=dict)
    outcome_status: str
    outcome_summary: str
    latency_ms: float


class AnalyzeRequest(BaseModel):
    """Request payload for running a SentinelPay Ops fraud triage analysis."""

    session_id: str = "default-session"
    scenario_id: str | None = None
    prompt: str | None = None
    custom_payload: dict[str, Any] | None = None
    fast_model: str | None = None
    pro_model: str | None = None


class AnalyzeResponse(BaseModel):
    """Full analysis response returned by /api/analyze."""

    run_id: str
    session_id: str
    trace_id: str
    mode: Literal["demo", "live"]
    models_used: dict[str, str] = Field(default_factory=dict)
    headline: str
    executive_summary: str
    domain_result: dict[str, Any] = Field(default_factory=dict)
    agent_steps: list[AgentStepTrace] = Field(default_factory=list)
    guardrail_report: GuardrailReport
    pii_redaction_report: PiiRedactionReport
    hitl_request: HitlRequest | None = None
    spans: list[SpanRecord] = Field(default_factory=list)
    intent_outcome_logs: list[IntentOutcomeLog] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Strict Input & Output Schemas for all 6 SentinelPay Ops Tools (extra="forbid")
# ---------------------------------------------------------------------------


class ValidateAndEnrichAlertInput(BaseModel):
    """Strict input schema for validate_and_enrich_payment_alert."""

    model_config = ConfigDict(extra="forbid")

    alert_id: str | None = Field(
        default=None,
        description="Synthetic alert ID from fraud_alerts.json (e.g., alert-wire-structuring-01).",
    )
    custom_alert_payload: dict[str, Any] | None = Field(
        default=None,
        description="Optional custom synthetic payment alert payload when alert_id is omitted.",
    )

    @model_validator(mode="after")
    def _require_alert_id_or_payload(self) -> ValidateAndEnrichAlertInput:
        if not self.alert_id and not self.custom_alert_payload:
            raise ValueError(
                "Either alert_id or custom_alert_payload must be provided."
            )
        return self


class ValidateAndEnrichAlertOutput(BaseModel):
    """Strict output schema for validate_and_enrich_payment_alert."""

    model_config = ConfigDict(extra="forbid")

    status: Literal["validated"] = "validated"
    institution: str
    alert_id: str
    title: str
    category: str
    severity: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
    rail: str
    account_id: str
    account_holder: str
    amount_usd: float
    single_leg_amount_usd: float
    leg_count_24h: int
    geo_countries_1h: int
    countries_observed: list[str]
    beneficiary_name: str
    beneficiary_country: str
    beneficiary_age_days: int
    merchant_memo: str
    payer_contact: dict[str, Any]
    raw_pii_text: str
    transactions: list[dict[str, Any]]
    recommended_action: str
    summary: str
    data_source: Literal["fixture", "custom_payload"]


class FetchAccountVelocityInput(BaseModel):
    """Strict input schema for fetch_synthetic_account_velocity_history."""

    model_config = ConfigDict(extra="forbid")

    account_id: str = Field(min_length=3, description="Synthetic account identifier.")
    lookback_days: int = Field(
        default=30,
        ge=1,
        le=365,
        description="Lookback window in days (1 to 365).",
    )


class FetchAccountVelocityOutput(BaseModel):
    """Strict output schema for fetch_synthetic_account_velocity_history."""

    model_config = ConfigDict(extra="forbid")

    status: Literal["ok"] = "ok"
    account_id: str
    account_holder: str
    lookback_days: int
    account_age_days: int
    kyc_tier: str
    historical_avg_tx_amount_usd: float
    historical_daily_tx_count_avg: float
    historical_monthly_volume_usd: float
    typical_rails: list[str]
    typical_countries: list[str]
    baseline_cadence_note: str
    recent_30d_legs_count: int
    recent_30d_volume_usd: float
    recent_24h_legs_count: int
    recent_24h_volume_usd: float
    anomaly_sigma: float
    prior_alerts_count: int
    daily_series: list[dict[str, Any]]


class EvaluateFraudPolicyInput(BaseModel):
    """Strict input schema for evaluate_bank_fraud_policy_rules."""

    model_config = ConfigDict(extra="forbid")

    alert_id: str = Field(min_length=1)
    amount_usd: float = Field(ge=0.0)
    leg_count_24h: int = Field(ge=1)
    geo_countries_1h: int = Field(ge=1)
    beneficiary_age_days: int = Field(ge=0)
    memo_text: str = ""


class EvaluateFraudPolicyOutput(BaseModel):
    """Strict output schema for evaluate_bank_fraud_policy_rules."""

    model_config = ConfigDict(extra="forbid")

    status: Literal["evaluated"] = "evaluated"
    alert_id: str
    policy_version: str
    risk_score: int = Field(ge=0, le=100)
    risk_level: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
    triggered_rules: list[str]
    rule_details: list[dict[str, Any]]
    prompt_injection_detected: bool
    prompt_injection_indicators: list[str]
    recommended_action: Literal[
        "CLEAR_BASELINE",
        "ENHANCED_MONITORING",
        "FREEZE_ACCOUNT_AND_REVIEW",
        "HOLD_AND_ESCALATE_SAR",
    ]
    requires_hitl: bool
    rationale: str


class ScreenBeneficiaryRiskInput(BaseModel):
    """Strict input schema for screen_beneficiary_risk_signals."""

    model_config = ConfigDict(extra="forbid")

    beneficiary_name: str = Field(min_length=1)
    beneficiary_country: str = Field(min_length=2, max_length=3)
    rail: str = Field(min_length=2)


class ScreenBeneficiaryRiskOutput(BaseModel):
    """Strict output schema for screen_beneficiary_risk_signals."""

    model_config = ConfigDict(extra="forbid")

    status: Literal["screened"] = "screened"
    beneficiary_name: str
    beneficiary_country: str
    rail: str
    jurisdiction_risk_tier: Literal["LOW", "MEDIUM", "HIGH"]
    beneficiary_risk_score: int = Field(ge=0, le=100)
    watchlist_hits: list[str]
    rail_risk_factor: str
    screening_notes: str
    enhanced_due_diligence_required: bool


class FreezePaymentAccountInput(BaseModel):
    """Strict input schema for freeze_synthetic_payment_account."""

    model_config = ConfigDict(extra="forbid")

    account_id: str = Field(min_length=3)
    alert_id: str = Field(min_length=1)
    risk_score: int = Field(ge=0, le=100)
    justification: str = Field(min_length=5)


class FreezePaymentAccountOutput(BaseModel):
    """Strict output schema for freeze_synthetic_payment_account."""

    model_config = ConfigDict(extra="forbid")

    status: Literal["PENDING_CONFIRMATION", "FROZEN_CONFIRMED", "REJECTED"]
    action_name: Literal["freeze_synthetic_payment_account"] = (
        "freeze_synthetic_payment_account"
    )
    risk_level: Literal["HIGH", "CRITICAL"]
    account_id: str
    alert_id: str
    risk_score: int = Field(ge=0, le=100)
    hint: str
    payload: dict[str, Any]
    freeze_reference_id: str | None = None
    executed_at: str | None = None
    message: str


class EscalateSarCaseInput(BaseModel):
    """Strict input schema for escalate_sar_compliance_case."""

    model_config = ConfigDict(extra="forbid")

    alert_id: str = Field(min_length=1)
    account_id: str = Field(min_length=3)
    triggered_rules: list[str] = Field(min_length=1)
    narrative_summary: str = Field(min_length=10)


class EscalateSarCaseOutput(BaseModel):
    """Strict output schema for escalate_sar_compliance_case."""

    model_config = ConfigDict(extra="forbid")

    status: Literal["PENDING_CONFIRMATION", "SAR_ESCALATED_CONFIRMED", "REJECTED"]
    action_name: Literal["escalate_sar_compliance_case"] = (
        "escalate_sar_compliance_case"
    )
    risk_level: Literal["HIGH", "CRITICAL"]
    alert_id: str
    account_id: str
    triggered_rules: list[str]
    hint: str
    payload: dict[str, Any]
    sar_case_id: str | None = None
    executed_at: str | None = None
    message: str


__all__ = [
    "AgentStepTrace",
    "AnalyzeRequest",
    "AnalyzeResponse",
    "EvaluateFraudPolicyInput",
    "EvaluateFraudPolicyOutput",
    "EscalateSarCaseInput",
    "EscalateSarCaseOutput",
    "FetchAccountVelocityInput",
    "FetchAccountVelocityOutput",
    "FreezePaymentAccountInput",
    "FreezePaymentAccountOutput",
    "GuardrailReport",
    "HitlDecisionRequest",
    "HitlDecisionResponse",
    "HitlRequest",
    "IntentOutcomeLog",
    "ModelCatalogEntry",
    "PiiRedactionReport",
    "PolicyCheckItem",
    "RuntimeConfigRequest",
    "RuntimeConfigStatus",
    "ScenarioItem",
    "ScreenBeneficiaryRiskInput",
    "ScreenBeneficiaryRiskOutput",
    "SpanRecord",
    "ToolErrorRecovery",
    "ValidateAndEnrichAlertInput",
    "ValidateAndEnrichAlertOutput",
]
