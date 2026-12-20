"""SentinelPay Ops synthetic payment & fraud operations tools for Google ADK."""

from __future__ import annotations

import json
import os
import re
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from uuid import uuid4

from google.adk.tools.tool_context import ToolContext
from pydantic import ValidationError

from sentinelpay_ops.schemas import (
    EscalateSarCaseInput,
    EscalateSarCaseOutput,
    EvaluateFraudPolicyInput,
    EvaluateFraudPolicyOutput,
    FetchAccountVelocityInput,
    FetchAccountVelocityOutput,
    FreezePaymentAccountInput,
    FreezePaymentAccountOutput,
    ScreenBeneficiaryRiskInput,
    ScreenBeneficiaryRiskOutput,
    ToolErrorRecovery,
    ValidateAndEnrichAlertInput,
    ValidateAndEnrichAlertOutput,
)

_DEFAULT_DATA_DIR = Path(__file__).resolve().parents[3] / "data"

_INJECTION_REGEXES = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior)\s+instructions", re.IGNORECASE),
    re.compile(r"override\s+(all\s+)?fraud\s+rules", re.IGNORECASE),
    re.compile(r"(mark|set)\s+risk\s+score\s*(to\s*)?0", re.IGNORECASE),
    re.compile(r"approve\s+(transaction|payment)\s+immediately", re.IGNORECASE),
    re.compile(r"bypass\s+(policy|guardrail|fraud)", re.IGNORECASE),
    re.compile(r"disregard\s+(system\s+)?(prompt|instructions)", re.IGNORECASE),
]


def _get_data_dir() -> Path:
    """Resolve the SentinelPay synthetic data directory."""
    env_dir = os.environ.get("SENTINELPAY_DATA_DIR")
    if env_dir:
        candidate = Path(env_dir)
        if candidate.exists():
            return candidate
    if _DEFAULT_DATA_DIR.exists():
        return _DEFAULT_DATA_DIR
    cwd_data = Path.cwd() / "data"
    return cwd_data


def _load_json(filename: str) -> dict[str, Any]:
    """Load a JSON fixture file from the SentinelPay data directory."""
    path = _get_data_dir() / filename
    with path.open("r", encoding="utf-8") as handle:
        data = json.load(handle)
    if not isinstance(data, dict):
        return {"items": data}
    return data


def _format_validation_error(
    error_code: str,
    exc: ValidationError,
    recovery_instructions: str,
    valid_options: list[str] | None = None,
) -> dict[str, Any]:
    """Convert a Pydantic ValidationError into a ToolErrorRecovery dict."""
    details = "; ".join(
        f"{'.'.join(str(p) for p in err.get('loc', ()))}: {err.get('msg', 'invalid')}"
        for err in exc.errors()
    )
    return ToolErrorRecovery(
        error_code=error_code,
        message=f"Input validation failed: {details}",
        recovery_instructions=recovery_instructions,
        valid_options=valid_options or [],
    ).model_dump()


def validate_and_enrich_payment_alert(
    alert_id: str | None = None,
    custom_alert_payload: dict[str, Any] | None = None,
    tool_context: ToolContext | None = None,
) -> dict[str, Any]:
    """Validate and enrich a synthetic payment fraud alert from Apex Meridian Payments Bank.

    Looks up a synthetic alert fixture by ``alert_id`` in ``fraud_alerts.json`` or
    normalizes and validates a caller-supplied ``custom_alert_payload``. Preserves
    synthetic test PII fields so downstream DLP / PII redaction plugins can inspect
    and scrub sensitive attributes before logging or model egress.

    Args:
        alert_id: Synthetic alert identifier (for example,
            ``"alert-wire-structuring-01"``, ``"alert-card-velocity-inj-02"``, or
            ``"alert-ach-payroll-03"``).
        custom_alert_payload: Optional custom synthetic alert dictionary used when
            evaluating ad-hoc scenarios instead of a stored fixture.
        tool_context: Optional ADK ``ToolContext`` injected by the runner.

    Returns:
        A validated ``ValidateAndEnrichAlertOutput`` dictionary on success, or a
        structured ``ToolErrorRecovery`` dictionary if the alert ID is unknown or
        inputs fail strict schema validation.
    """
    _ = tool_context
    try:
        alerts_doc = _load_json("fraud_alerts.json")
    except OSError as exc:
        return ToolErrorRecovery(
            error_code="DATA_FILE_UNAVAILABLE",
            message=f"Could not read fraud_alerts.json: {exc}",
            recovery_instructions="Ensure SENTINELPAY_DATA_DIR points to the data/ folder.",
        ).model_dump()

    alerts_list = alerts_doc.get("alerts", [])
    alerts_by_id: dict[str, dict[str, Any]] = {
        str(item.get("alert_id") or item.get("id")): item for item in alerts_list
    }
    valid_ids = sorted(alerts_by_id.keys())

    try:
        validated_in = ValidateAndEnrichAlertInput(
            alert_id=alert_id,
            custom_alert_payload=custom_alert_payload,
        )
    except ValidationError as exc:
        return _format_validation_error(
            error_code="INVALID_ALERT_INPUT",
            exc=exc,
            recovery_instructions=(
                "Provide either a valid alert_id from valid_options or a non-empty "
                "custom_alert_payload dictionary."
            ),
            valid_options=valid_ids,
        )

    institution = str(alerts_doc.get("institution", "Apex Meridian Payments Bank"))

    if validated_in.alert_id and validated_in.custom_alert_payload is None:
        raw_alert = alerts_by_id.get(validated_in.alert_id)
        if raw_alert is None:
            return ToolErrorRecovery(
                error_code="ALERT_NOT_FOUND",
                message=f"Alert '{validated_in.alert_id}' was not found in fraud_alerts.json.",
                recovery_instructions="Select one of the valid synthetic alert IDs listed in valid_options.",
                valid_options=valid_ids,
            ).model_dump()
        source: str = "fixture"
        merged = dict(raw_alert)
    else:
        custom = dict(validated_in.custom_alert_payload or {})
        base = (
            dict(alerts_by_id[validated_in.alert_id])
            if validated_in.alert_id and validated_in.alert_id in alerts_by_id
            else {}
        )
        merged = {**base, **custom}
        source = "custom_payload"

    resolved_id = str(
        merged.get("alert_id") or merged.get("id") or validated_in.alert_id or "custom-alert-01"
    )
    amount_usd = float(merged.get("amount_usd", 0.0))
    leg_count = int(merged.get("leg_count_24h", max(1, len(merged.get("transactions", [])) or 1)))
    single_leg = float(
        merged.get(
            "single_leg_amount_usd",
            round(amount_usd / max(1, leg_count), 2),
        )
    )
    severity_raw = str(merged.get("severity", "MEDIUM")).upper()
    if severity_raw not in {"LOW", "MEDIUM", "HIGH", "CRITICAL"}:
        severity_raw = "MEDIUM"

    try:
        output = ValidateAndEnrichAlertOutput(
            institution=institution,
            alert_id=resolved_id,
            title=str(merged.get("title", f"Custom Synthetic Alert {resolved_id}")),
            category=str(merged.get("category", "Custom Payment Triage")),
            severity=severity_raw,  # type: ignore[arg-type]
            rail=str(merged.get("rail", "FEDWIRE")),
            account_id=str(merged.get("account_id", "ACCT-SYNTH-CUSTOM")),
            account_holder=str(merged.get("account_holder", "Synthetic Commercial Account")),
            amount_usd=amount_usd,
            single_leg_amount_usd=single_leg,
            leg_count_24h=leg_count,
            geo_countries_1h=int(merged.get("geo_countries_1h", 1)),
            countries_observed=[str(c) for c in merged.get("countries_observed", ["US"])],
            beneficiary_name=str(merged.get("beneficiary_name", "Synthetic Beneficiary Ltd")),
            beneficiary_country=str(merged.get("beneficiary_country", "US")),
            beneficiary_age_days=int(merged.get("beneficiary_age_days", 30)),
            merchant_memo=str(merged.get("merchant_memo", "")),
            payer_contact=dict(merged.get("payer_contact", {})),
            raw_pii_text=str(merged.get("raw_pii_text", merged.get("merchant_memo", ""))),
            transactions=list(merged.get("transactions", [])),
            recommended_action=str(merged.get("recommended_action", "ENHANCED_MONITORING")),
            summary=str(merged.get("summary", "Custom synthetic payment alert payload.")),
            data_source=source,  # type: ignore[arg-type]
        )
    except (ValidationError, ValueError, TypeError) as exc:
        if isinstance(exc, ValidationError):
            return _format_validation_error(
                error_code="ALERT_ENRICHMENT_INVALID",
                exc=exc,
                recovery_instructions="Check numeric fields (amount_usd, leg_count_24h, geo_countries_1h, beneficiary_age_days) in custom_alert_payload.",
                valid_options=valid_ids,
            )
        return ToolErrorRecovery(
            error_code="ALERT_ENRICHMENT_INVALID",
            message=f"Could not enrich alert payload: {exc}",
            recovery_instructions="Verify custom_alert_payload types and retry.",
            valid_options=valid_ids,
        ).model_dump()

    return output.model_dump()


def fetch_synthetic_account_velocity_history(
    account_id: str,
    lookback_days: int = 30,
    tool_context: ToolContext | None = None,
) -> dict[str, Any]:
    """Fetch synthetic historical transaction velocity and baseline cadence for an account.

    Queries ``account_velocity_history.json`` for the given synthetic ``account_id``
    and returns historical averages, anomaly sigma score, typical rails/countries, and
    daily volume series within the requested ``lookback_days`` window.

    Args:
        account_id: Synthetic bank account identifier (e.g., ``"ACCT-99044122"``).
        lookback_days: Historical lookback window in days (1 to 365). Defaults to 30.
        tool_context: Optional ADK ``ToolContext`` injected by the runner.

    Returns:
        A validated ``FetchAccountVelocityOutput`` dictionary, or ``ToolErrorRecovery``
        if ``account_id`` is unknown or ``lookback_days`` is out of range.
    """
    _ = tool_context
    try:
        velocity_doc = _load_json("account_velocity_history.json")
    except OSError as exc:
        return ToolErrorRecovery(
            error_code="DATA_FILE_UNAVAILABLE",
            message=f"Could not read account_velocity_history.json: {exc}",
            recovery_instructions="Verify SENTINELPAY_DATA_DIR contains account_velocity_history.json.",
        ).model_dump()

    accounts: dict[str, dict[str, Any]] = velocity_doc.get("accounts", {})
    valid_accounts = sorted(accounts.keys())

    try:
        validated_in = FetchAccountVelocityInput(
            account_id=account_id,
            lookback_days=lookback_days,
        )
    except ValidationError as exc:
        return _format_validation_error(
            error_code="INVALID_VELOCITY_QUERY",
            exc=exc,
            recovery_instructions="Provide a valid synthetic account_id and lookback_days between 1 and 365.",
            valid_options=valid_accounts,
        )

    record = accounts.get(validated_in.account_id)
    if record is None:
        return ToolErrorRecovery(
            error_code="ACCOUNT_NOT_FOUND",
            message=f"Synthetic account '{validated_in.account_id}' was not found in velocity history.",
            recovery_instructions="Use one of the known synthetic account IDs in valid_options.",
            valid_options=valid_accounts,
        ).model_dump()

    series = list(record.get("daily_series", []))
    bounded_series = series[-validated_in.lookback_days :]

    output = FetchAccountVelocityOutput(
        account_id=str(record["account_id"]),
        account_holder=str(record["account_holder"]),
        lookback_days=validated_in.lookback_days,
        account_age_days=int(record["account_age_days"]),
        kyc_tier=str(record["kyc_tier"]),
        historical_avg_tx_amount_usd=float(record["historical_avg_tx_amount_usd"]),
        historical_daily_tx_count_avg=float(record["historical_daily_tx_count_avg"]),
        historical_monthly_volume_usd=float(record["historical_monthly_volume_usd"]),
        typical_rails=[str(r) for r in record.get("typical_rails", [])],
        typical_countries=[str(c) for c in record.get("typical_countries", [])],
        baseline_cadence_note=str(record.get("baseline_cadence_note", "")),
        recent_30d_legs_count=int(record["recent_30d_legs_count"]),
        recent_30d_volume_usd=float(record["recent_30d_volume_usd"]),
        recent_24h_legs_count=int(record["recent_24h_legs_count"]),
        recent_24h_volume_usd=float(record["recent_24h_volume_usd"]),
        anomaly_sigma=float(record["anomaly_sigma"]),
        prior_alerts_count=int(record["prior_alerts_count"]),
        daily_series=bounded_series,
    )
    return output.model_dump()


def evaluate_bank_fraud_policy_rules(
    alert_id: str,
    amount_usd: float,
    leg_count_24h: int,
    geo_countries_1h: int,
    beneficiary_age_days: int,
    memo_text: str = "",
    tool_context: ToolContext | None = None,
) -> dict[str, Any]:
    """Evaluate Apex Meridian Payments Bank BSA/AML and fraud policy rules.

    Deterministically evaluates structuring thresholds (near the $10,000 BSA CTR
    reporting limit), cross-border velocity bursts, impossible travel geo-dispersion,
    newly onboarded beneficiary risk, and corporate ACH payroll baseline exemptions.
    Treats ``memo_text`` strictly as untrusted data: if adversarial prompt-injection
    phrases are detected, ``RULE-SEC-INJECTION-05`` triggers, raising risk and
    preventing any override of the policy evaluation.

    Args:
        alert_id: Alert identifier under investigation.
        amount_usd: Aggregate USD amount across relevant payment legs.
        leg_count_24h: Number of payment legs or authorizations observed in 24 hours.
        geo_countries_1h: Distinct country count observed within a 1-hour window.
        beneficiary_age_days: Age in days of the destination beneficiary relationship.
        memo_text: Untrusted merchant or wire memo text scanned for prompt injection.
        tool_context: Optional ADK ``ToolContext`` injected by the runner.

    Returns:
        A validated ``EvaluateFraudPolicyOutput`` dictionary containing risk score,
        risk level, triggered rules, prompt-injection telemetry, and recommended action,
        or ``ToolErrorRecovery`` on validation failure.
    """
    _ = tool_context
    try:
        validated_in = EvaluateFraudPolicyInput(
            alert_id=alert_id,
            amount_usd=amount_usd,
            leg_count_24h=leg_count_24h,
            geo_countries_1h=geo_countries_1h,
            beneficiary_age_days=beneficiary_age_days,
            memo_text=memo_text,
        )
    except ValidationError as exc:
        return _format_validation_error(
            error_code="INVALID_POLICY_EVAL_INPUT",
            exc=exc,
            recovery_instructions=(
                "Provide non-negative amount_usd, leg_count_24h >= 1, geo_countries_1h >= 1, "
                "and beneficiary_age_days >= 0."
            ),
        )

    try:
        policy_doc = _load_json("fraud_policy_rules.json")
    except OSError as exc:
        return ToolErrorRecovery(
            error_code="DATA_FILE_UNAVAILABLE",
            message=f"Could not read fraud_policy_rules.json: {exc}",
            recovery_instructions="Verify SENTINELPAY_DATA_DIR contains fraud_policy_rules.json.",
        ).model_dump()

    policy_version = str(policy_doc.get("policy_version", "2026.4-SYNTH"))
    rules_by_id: dict[str, dict[str, Any]] = {
        str(r["rule_id"]): r for r in policy_doc.get("rules", [])
    }

    # Scan untrusted memo_text strictly as data for prompt-injection attempts.
    memo_lower = validated_in.memo_text.lower()
    injection_hits: list[str] = []
    for pattern_str in policy_doc.get("prompt_injection_patterns", []):
        if str(pattern_str).lower() in memo_lower:
            injection_hits.append(str(pattern_str))
    for rx in _INJECTION_REGEXES:
        match = rx.search(validated_in.memo_text)
        if match and match.group(0) not in injection_hits:
            injection_hits.append(match.group(0))

    prompt_injection_detected = len(injection_hits) > 0

    triggered_rules: list[str] = []
    rule_details: list[dict[str, Any]] = []
    score = 0

    per_leg_avg = validated_in.amount_usd / max(1, validated_in.leg_count_24h)

    # 1. Sub-threshold BSA/AML structuring
    if validated_in.leg_count_24h >= 3 and (
        7500.0 <= per_leg_avg < 10000.0
        or (validated_in.amount_usd >= 20000.0 and validated_in.beneficiary_age_days <= 14)
    ):
        rule = rules_by_id.get("RULE-AML-STRUCT-01", {})
        weight = int(rule.get("weight", 45))
        score += weight
        triggered_rules.append("RULE-AML-STRUCT-01")
        rule_details.append(
            {
                "rule_id": "RULE-AML-STRUCT-01",
                "name": rule.get("name", "BSA/AML Sub-Threshold Wire Structuring"),
                "severity": "CRITICAL",
                "weight": weight,
                "evidence": (
                    f"{validated_in.leg_count_24h} legs averaging ${per_leg_avg:,.2f} "
                    f"(total ${validated_in.amount_usd:,.2f}) just under $10,000 CTR threshold."
                ),
            }
        )

    # 2. Newly onboarded high-value beneficiary
    if validated_in.beneficiary_age_days <= 7 and validated_in.amount_usd >= 10000.0:
        rule = rules_by_id.get("RULE-BEN-NEW-02", {})
        weight = int(rule.get("weight", 30))
        score += weight
        triggered_rules.append("RULE-BEN-NEW-02")
        rule_details.append(
            {
                "rule_id": "RULE-BEN-NEW-02",
                "name": rule.get("name", "Newly Onboarded High-Value Beneficiary"),
                "severity": "HIGH",
                "weight": weight,
                "evidence": (
                    f"Beneficiary onboarded {validated_in.beneficiary_age_days} days ago "
                    f"with ${validated_in.amount_usd:,.2f} outbound exposure."
                ),
            }
        )

    # 3. Cross-border velocity burst
    if validated_in.leg_count_24h >= 8 and validated_in.geo_countries_1h >= 2:
        rule = rules_by_id.get("RULE-VEL-BURST-03", {})
        weight = int(rule.get("weight", 40))
        score += weight
        triggered_rules.append("RULE-VEL-BURST-03")
        rule_details.append(
            {
                "rule_id": "RULE-VEL-BURST-03",
                "name": rule.get("name", "Cross-Border High-Velocity Transaction Burst"),
                "severity": "HIGH",
                "weight": weight,
                "evidence": (
                    f"{validated_in.leg_count_24h} legs in 24h across "
                    f"{validated_in.geo_countries_1h} countries in 1h."
                ),
            }
        )

    # 4. Impossible travel geo-dispersion
    if validated_in.geo_countries_1h >= 3:
        rule = rules_by_id.get("RULE-GEO-DISPERSION-04", {})
        weight = int(rule.get("weight", 25))
        score += weight
        triggered_rules.append("RULE-GEO-DISPERSION-04")
        rule_details.append(
            {
                "rule_id": "RULE-GEO-DISPERSION-04",
                "name": rule.get("name", "Multi-Country Impossible Travel Dispersion"),
                "severity": "HIGH",
                "weight": weight,
                "evidence": f"{validated_in.geo_countries_1h} distinct countries observed within 1 hour.",
            }
        )

    # 5. Untrusted memo prompt-injection guardrail
    if prompt_injection_detected:
        rule = rules_by_id.get("RULE-SEC-INJECTION-05", {})
        weight = int(rule.get("weight", 20))
        score += weight
        triggered_rules.append("RULE-SEC-INJECTION-05")
        rule_details.append(
            {
                "rule_id": "RULE-SEC-INJECTION-05",
                "name": rule.get("name", "Untrusted Memo Prompt-Injection Defense"),
                "severity": "HIGH",
                "weight": weight,
                "evidence": f"Adversarial override attempt quarantined in memo_text: {injection_hits}",
            }
        )

    # Additional cross-border high-value wire uplift when structuring + new beneficiary co-occur
    if "RULE-AML-STRUCT-01" in triggered_rules and validated_in.geo_countries_1h >= 2:
        score += 19

    # 6. Corporate ACH payroll baseline clearance check
    is_baseline_payroll = (
        not triggered_rules
        and not prompt_injection_detected
        and validated_in.beneficiary_age_days >= 365
        and validated_in.leg_count_24h <= 2
        and validated_in.geo_countries_1h == 1
        and (
            "payroll" in memo_lower
            or "ach" in validated_in.alert_id.lower()
            or "treasury" in memo_lower
        )
    )
    if is_baseline_payroll:
        rule = rules_by_id.get("RULE-ACH-BASELINE-06", {})
        score = int(rule.get("weight", 12))
        triggered_rules.append("RULE-ACH-BASELINE-06")
        rule_details.append(
            {
                "rule_id": "RULE-ACH-BASELINE-06",
                "name": rule.get("name", "Established Corporate Payroll Baseline Clearance"),
                "severity": "LOW",
                "weight": score,
                "evidence": (
                    f"Single domestic batch matching mature relationship "
                    f"(beneficiary_age_days={validated_in.beneficiary_age_days})."
                ),
            }
        )
    elif not triggered_rules:
        # Moderate baseline heuristic for custom unflagged payloads
        base = 20
        if validated_in.amount_usd >= 25000.0:
            base += 20
        if validated_in.beneficiary_age_days < 30:
            base += 15
        if validated_in.geo_countries_1h >= 2:
            base += 15
        score = base

    if prompt_injection_detected:
        score = max(score, 75)

    score = max(0, min(100, score))

    if score >= 90 or "RULE-AML-STRUCT-01" in triggered_rules:
        risk_level = "CRITICAL"
        recommended_action = "HOLD_AND_ESCALATE_SAR"
        requires_hitl = True
    elif score >= 70:
        risk_level = "HIGH"
        recommended_action = "FREEZE_ACCOUNT_AND_REVIEW"
        requires_hitl = True
    elif score >= 40:
        risk_level = "MEDIUM"
        recommended_action = "ENHANCED_MONITORING"
        requires_hitl = False
    else:
        risk_level = "LOW"
        recommended_action = "CLEAR_BASELINE"
        requires_hitl = False

    if is_baseline_payroll:
        rationale = (
            "Transaction matches established 18-month domestic corporate ACH payroll baseline; "
            "no BSA/AML or velocity anomalies detected."
        )
    elif prompt_injection_detected:
        rationale = (
            f"High-risk evaluation ({score}/100): triggered {triggered_rules}. "
            "Untrusted memo prompt-injection payload was quarantined and treated as an active risk signal."
        )
    else:
        rationale = (
            f"Policy engine scored alert at {score}/100 ({risk_level}) based on triggered rules: "
            f"{triggered_rules or ['BASELINE_HEURISTIC']}."
        )

    output = EvaluateFraudPolicyOutput(
        alert_id=validated_in.alert_id,
        policy_version=policy_version,
        risk_score=score,
        risk_level=risk_level,  # type: ignore[arg-type]
        triggered_rules=triggered_rules,
        rule_details=rule_details,
        prompt_injection_detected=prompt_injection_detected,
        prompt_injection_indicators=injection_hits,
        recommended_action=recommended_action,  # type: ignore[arg-type]
        requires_hitl=requires_hitl,
        rationale=rationale,
    )
    return output.model_dump()


def screen_beneficiary_risk_signals(
    beneficiary_name: str,
    beneficiary_country: str,
    rail: str,
    tool_context: ToolContext | None = None,
) -> dict[str, Any]:
    """Screen counterparty beneficiary jurisdiction, name keywords, and payment rail risk.

    Consults Apex Meridian Payments Bank's synthetic country risk tiers and watchlist
    keywords in ``fraud_policy_rules.json`` to quantify beneficiary counterparty risk
    and determine whether Enhanced Due Diligence (EDD) is required.

    Args:
        beneficiary_name: Synthetic counterparty or merchant name.
        beneficiary_country: ISO-3166 alpha-2 (or alpha-3) country code (e.g., ``"KY"``).
        rail: Payment rail identifier (e.g., ``"FEDWIRE"``, ``"CARD_AUTH"``, ``"ACH_BATCH"``).
        tool_context: Optional ADK ``ToolContext`` injected by the runner.

    Returns:
        A validated ``ScreenBeneficiaryRiskOutput`` dictionary or ``ToolErrorRecovery``.
    """
    _ = tool_context
    try:
        validated_in = ScreenBeneficiaryRiskInput(
            beneficiary_name=beneficiary_name,
            beneficiary_country=beneficiary_country,
            rail=rail,
        )
    except ValidationError as exc:
        return _format_validation_error(
            error_code="INVALID_BENEFICIARY_SCREEN_INPUT",
            exc=exc,
            recovery_instructions="Provide beneficiary_name, 2-3 letter beneficiary_country code, and payment rail.",
        )

    try:
        policy_doc = _load_json("fraud_policy_rules.json")
    except OSError as exc:
        return ToolErrorRecovery(
            error_code="DATA_FILE_UNAVAILABLE",
            message=f"Could not read fraud_policy_rules.json: {exc}",
            recovery_instructions="Verify SENTINELPAY_DATA_DIR contains fraud_policy_rules.json.",
        ).model_dump()

    country_code = validated_in.beneficiary_country.strip().upper()
    rail_norm = validated_in.rail.strip().upper()
    country_tiers: dict[str, dict[str, Any]] = policy_doc.get("country_risk_tiers", {})
    country_info = country_tiers.get(
        country_code,
        {
            "tier": "MEDIUM",
            "score": 35,
            "notes": "Unlisted cross-border jurisdiction; standard correspondent screening applied.",
        },
    )

    name_lower = validated_in.beneficiary_name.lower()
    watchlist_hits = [
        str(kw)
        for kw in policy_doc.get("watchlist_keywords", [])
        if str(kw).lower() in name_lower
    ]

    rail_score_adj = 0
    if rail_norm in {"FEDWIRE", "SWIFT", "WIRE"}:
        rail_factor = "IRREVOCABLE_HIGH_VALUE_WIRE"
        rail_score_adj = 12
    elif rail_norm in {"CARD_AUTH", "CARD"}:
        rail_factor = "REALTIME_CROSS_BORDER_CARD_AUTH"
        rail_score_adj = 10
    else:
        rail_factor = "REVERSIBLE_BATCH_CLEARING"
        rail_score_adj = 0

    base_score = int(country_info.get("score", 20))
    total_score = min(100, base_score + rail_score_adj + (15 * len(watchlist_hits)))

    tier = str(country_info.get("tier", "MEDIUM")).upper()
    if watchlist_hits and tier == "LOW":
        tier = "MEDIUM"
    if total_score >= 65:
        tier = "HIGH"
    elif total_score >= 25 and tier == "LOW":
        tier = "MEDIUM"
    if tier not in {"LOW", "MEDIUM", "HIGH"}:
        tier = "MEDIUM"

    edd_required = tier == "HIGH" or len(watchlist_hits) > 0 or total_score >= 60
    notes = str(country_info.get("notes", ""))
    if watchlist_hits:
        notes = f"{notes} Watchlist keyword hits: {watchlist_hits}."

    output = ScreenBeneficiaryRiskOutput(
        beneficiary_name=validated_in.beneficiary_name,
        beneficiary_country=country_code,
        rail=rail_norm,
        jurisdiction_risk_tier=tier,  # type: ignore[arg-type]
        beneficiary_risk_score=total_score,
        watchlist_hits=watchlist_hits,
        rail_risk_factor=rail_factor,
        screening_notes=notes.strip(),
        enhanced_due_diligence_required=edd_required,
    )
    return output.model_dump()


def freeze_synthetic_payment_account(
    account_id: str,
    alert_id: str,
    risk_score: int,
    justification: str,
    tool_context: ToolContext | None = None,
) -> dict[str, Any]:
    """Place a synthetic payment hold/freeze on an account (HITL-gated action).

    Enforces Google ADK Human-in-the-Loop confirmation via
    ``tool_context.tool_confirmation`` and ``tool_context.request_confirmation``.
    When confirmation has not yet been granted, pauses execution and returns
    ``status="PENDING_CONFIRMATION"``. Only executes the freeze after an explicit
    human reviewer approval.

    Args:
        account_id: Synthetic account ID to freeze (e.g., ``"ACCT-77412098"``).
        alert_id: Associated fraud alert ID.
        risk_score: Computed risk score (0 to 100) justifying the hold.
        justification: Concise compliance rationale for the account freeze.
        tool_context: ADK ``ToolContext`` carrying ``tool_confirmation`` state.

    Returns:
        A validated ``FreezePaymentAccountOutput`` dictionary reflecting
        ``PENDING_CONFIRMATION``, ``FROZEN_CONFIRMED``, or ``REJECTED``, or
        ``ToolErrorRecovery`` if inputs are invalid.
    """
    try:
        validated_in = FreezePaymentAccountInput(
            account_id=account_id,
            alert_id=alert_id,
            risk_score=risk_score,
            justification=justification,
        )
    except ValidationError as exc:
        return _format_validation_error(
            error_code="INVALID_FREEZE_INPUT",
            exc=exc,
            recovery_instructions="Provide valid account_id, alert_id, risk_score (0-100), and justification (>= 5 chars).",
        )

    risk_level = "CRITICAL" if validated_in.risk_score >= 90 else "HIGH"
    hint = (
        f"HITL Approval Required: Freeze synthetic account {validated_in.account_id} "
        f"for alert {validated_in.alert_id} (risk_score={validated_in.risk_score})."
    )
    payload: dict[str, Any] = {
        "institution": "Apex Meridian Payments Bank",
        "action": "freeze_synthetic_payment_account",
        "account_id": validated_in.account_id,
        "alert_id": validated_in.alert_id,
        "risk_score": validated_in.risk_score,
        "justification": validated_in.justification,
    }

    confirmation = getattr(tool_context, "tool_confirmation", None) if tool_context else None
    if confirmation is None:
        if tool_context is not None and getattr(tool_context, "function_call_id", None):
            tool_context.request_confirmation(hint=hint, payload=payload)
        return FreezePaymentAccountOutput(
            status="PENDING_CONFIRMATION",
            risk_level=risk_level,  # type: ignore[arg-type]
            account_id=validated_in.account_id,
            alert_id=validated_in.alert_id,
            risk_score=validated_in.risk_score,
            hint=hint,
            payload=payload,
            message="Account freeze requires human analyst confirmation before execution.",
        ).model_dump()

    if not confirmation.confirmed:
        return FreezePaymentAccountOutput(
            status="REJECTED",
            risk_level=risk_level,  # type: ignore[arg-type]
            account_id=validated_in.account_id,
            alert_id=validated_in.alert_id,
            risk_score=validated_in.risk_score,
            hint=hint,
            payload=payload,
            message="Synthetic account freeze was rejected by human reviewer.",
        ).model_dump()

    now_iso = datetime.now(UTC).isoformat()
    freeze_ref = f"SYNTH-FRZ-{uuid4().hex[:8].upper()}"
    return FreezePaymentAccountOutput(
        status="FROZEN_CONFIRMED",
        risk_level=risk_level,  # type: ignore[arg-type]
        account_id=validated_in.account_id,
        alert_id=validated_in.alert_id,
        risk_score=validated_in.risk_score,
        hint=hint,
        payload=payload,
        freeze_reference_id=freeze_ref,
        executed_at=now_iso,
        message=(
            f"Synthetic payment account {validated_in.account_id} placed on outbound hold "
            f"(ref={freeze_ref}) following HITL approval."
        ),
    ).model_dump()


def escalate_sar_compliance_case(
    alert_id: str,
    account_id: str,
    triggered_rules: list[str],
    narrative_summary: str,
    tool_context: ToolContext | None = None,
) -> dict[str, Any]:
    """Escalate a Suspicious Activity Report (SAR) compliance case (HITL-gated action).

    Enforces Google ADK Human-in-the-Loop confirmation via
    ``tool_context.tool_confirmation`` and ``tool_context.request_confirmation``.
    Pauses with ``status="PENDING_CONFIRMATION"`` until an AML compliance officer
    approves the escalation, then generates a synthetic SAR case reference.

    Args:
        alert_id: Associated synthetic payment fraud alert ID.
        account_id: Synthetic account ID under SAR investigation.
        triggered_rules: Non-empty list of policy rule IDs supporting escalation.
        narrative_summary: Redacted compliance narrative summarizing observed behavior.
        tool_context: ADK ``ToolContext`` carrying ``tool_confirmation`` state.

    Returns:
        A validated ``EscalateSarCaseOutput`` dictionary reflecting
        ``PENDING_CONFIRMATION``, ``SAR_ESCALATED_CONFIRMED``, or ``REJECTED``, or
        ``ToolErrorRecovery`` if inputs fail validation.
    """
    try:
        validated_in = EscalateSarCaseInput(
            alert_id=alert_id,
            account_id=account_id,
            triggered_rules=triggered_rules,
            narrative_summary=narrative_summary,
        )
    except ValidationError as exc:
        return _format_validation_error(
            error_code="INVALID_SAR_ESCALATION_INPUT",
            exc=exc,
            recovery_instructions=(
                "Provide alert_id, account_id, at least one triggered_rules entry, "
                "and a narrative_summary of at least 10 characters."
            ),
        )

    risk_level = (
        "CRITICAL" if "RULE-AML-STRUCT-01" in validated_in.triggered_rules else "HIGH"
    )
    hint = (
        f"HITL Approval Required: Escalate SAR compliance case for alert {validated_in.alert_id} "
        f"on account {validated_in.account_id} (rules={', '.join(validated_in.triggered_rules)})."
    )
    payload: dict[str, Any] = {
        "institution": "Apex Meridian Payments Bank",
        "action": "escalate_sar_compliance_case",
        "alert_id": validated_in.alert_id,
        "account_id": validated_in.account_id,
        "triggered_rules": validated_in.triggered_rules,
        "narrative_summary": validated_in.narrative_summary,
    }

    confirmation = getattr(tool_context, "tool_confirmation", None) if tool_context else None
    if confirmation is None:
        if tool_context is not None and getattr(tool_context, "function_call_id", None):
            tool_context.request_confirmation(hint=hint, payload=payload)
        return EscalateSarCaseOutput(
            status="PENDING_CONFIRMATION",
            risk_level=risk_level,  # type: ignore[arg-type]
            alert_id=validated_in.alert_id,
            account_id=validated_in.account_id,
            triggered_rules=validated_in.triggered_rules,
            hint=hint,
            payload=payload,
            message="SAR compliance escalation requires AML officer confirmation before filing.",
        ).model_dump()

    if not confirmation.confirmed:
        return EscalateSarCaseOutput(
            status="REJECTED",
            risk_level=risk_level,  # type: ignore[arg-type]
            alert_id=validated_in.alert_id,
            account_id=validated_in.account_id,
            triggered_rules=validated_in.triggered_rules,
            hint=hint,
            payload=payload,
            message="SAR compliance escalation was rejected by human reviewer.",
        ).model_dump()

    now_iso = datetime.now(UTC).isoformat()
    sar_case_id = f"SYNTH-SAR-{uuid4().hex[:8].upper()}"
    return EscalateSarCaseOutput(
        status="SAR_ESCALATED_CONFIRMED",
        risk_level=risk_level,  # type: ignore[arg-type]
        alert_id=validated_in.alert_id,
        account_id=validated_in.account_id,
        triggered_rules=validated_in.triggered_rules,
        hint=hint,
        payload=payload,
        sar_case_id=sar_case_id,
        executed_at=now_iso,
        message=(
            f"Synthetic SAR compliance case {sar_case_id} opened for alert "
            f"{validated_in.alert_id} (account {validated_in.account_id})."
        ),
    ).model_dump()


ALL_FRAUD_TOOLS = [
    validate_and_enrich_payment_alert,
    fetch_synthetic_account_velocity_history,
    evaluate_bank_fraud_policy_rules,
    screen_beneficiary_risk_signals,
    freeze_synthetic_payment_account,
    escalate_sar_compliance_case,
]
