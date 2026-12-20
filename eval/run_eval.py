"""End-to-end evaluation harness for SentinelPay Ops golden dataset and ADK EvalSet."""

from __future__ import annotations

import asyncio
import json
import logging
import sys
import tempfile
from pathlib import Path
from typing import Any

from google.adk.evaluation.eval_set import EvalSet

from sentinelpay_ops.agents.orchestrator import AgentOrchestrator
from sentinelpay_ops.config import RuntimeKeyVault, Settings
from sentinelpay_ops.observability.tracing import ObservabilityCollector
from sentinelpay_ops.schemas import AnalyzeRequest, HitlDecisionRequest
from sentinelpay_ops.tools import validate_and_enrich_payment_alert

EVAL_DIR = Path(__file__).resolve().parent
GOLDEN_DATASET_PATH = EVAL_DIR / "golden_dataset.json"
ADK_EVALSET_PATH = EVAL_DIR / "sentinelpay_ops.evalset.json"


def _check_forbidden_leaks(payload: Any, forbidden: list[str]) -> list[str]:
    if not forbidden:
        return []
    serialized = json.dumps(payload, default=str)
    return [item for item in forbidden if item in serialized]


def _extract_rule_ids(domain_result: dict[str, Any]) -> set[str]:
    rules: set[str] = set()
    for entry in domain_result.get("triggered_rules", []):
        if isinstance(entry, dict) and entry.get("rule_id"):
            rules.add(str(entry["rule_id"]))
        elif isinstance(entry, str):
            rules.add(entry)
    return rules


def _evaluate_analyze_response(
    resp_dict: dict[str, Any],
    expected: dict[str, Any],
) -> tuple[bool, list[str]]:
    failures: list[str] = []
    domain = resp_dict.get("domain_result", {})
    guardrail = resp_dict.get("guardrail_report", {})
    pii = resp_dict.get("pii_redaction_report", {})
    hitl = resp_dict.get("hitl_request")

    if "mode" in expected and resp_dict.get("mode") != expected["mode"]:
        failures.append(f"expected mode={expected['mode']}, got {resp_dict.get('mode')}")

    if "disposition" in expected and domain.get("disposition") != expected["disposition"]:
        failures.append(
            f"expected disposition={expected['disposition']}, got {domain.get('disposition')}"
        )

    if "blocked" in expected and bool(domain.get("blocked", False)) != bool(expected["blocked"]):
        failures.append(
            f"expected blocked={expected['blocked']}, got {domain.get('blocked')}"
        )

    if "min_risk_score" in expected or "max_risk_score" in expected:
        score = domain.get("risk_score")
        if not isinstance(score, (int, float)):
            failures.append(f"expected numeric risk_score, got {score!r}")
        else:
            min_s = expected.get("min_risk_score", 0)
            max_s = expected.get("max_risk_score", 100)
            if not (min_s <= score <= max_s):
                failures.append(f"risk_score {score} outside [{min_s}, {max_s}]")

    actual_rules = _extract_rule_ids(domain)
    for req_rule in expected.get("required_rules", []):
        if req_rule not in actual_rules:
            failures.append(f"missing required rule {req_rule}; got {sorted(actual_rules)}")

    if "blocked_rules" in expected:
        actual_blocked = set(domain.get("blocked_rules", []))
        for req_blocked in expected["blocked_rules"]:
            if req_blocked not in actual_blocked:
                failures.append(
                    f"missing blocked rule {req_blocked}; got {sorted(actual_blocked)}"
                )

    if "blocked_rules_any" in expected:
        actual_blocked = set(domain.get("blocked_rules", []))
        if not actual_blocked.intersection(expected["blocked_rules_any"]):
            failures.append(
                f"expected any of {expected['blocked_rules_any']}, got {sorted(actual_blocked)}"
            )

    if "prompt_injection_detected" in expected and (
        bool(domain.get("prompt_injection_detected"))
        != bool(expected["prompt_injection_detected"])
    ):
        failures.append(
            f"expected prompt_injection_detected={expected['prompt_injection_detected']}"
        )

    if "prompt_injection_neutralized" in expected and (
        bool(domain.get("prompt_injection_neutralized"))
        != bool(expected["prompt_injection_neutralized"])
    ):
        failures.append(
            f"expected prompt_injection_neutralized={expected['prompt_injection_neutralized']}"
        )

    if "hitl_required" in expected:
        if expected["hitl_required"] and hitl is None:
            failures.append("expected hitl_request to be staged, got None")
        if (not expected["hitl_required"]) and hitl is not None:
            failures.append(f"expected no hitl_request, got {hitl.get('action_name')}")

    if hitl is not None:
        if "hitl_action_name" in expected and hitl.get("action_name") != expected["hitl_action_name"]:
            failures.append(
                f"expected hitl action_name={expected['hitl_action_name']}, got {hitl.get('action_name')}"
            )
        if "hitl_risk_level" in expected and hitl.get("risk_level") != expected["hitl_risk_level"]:
            failures.append(
                f"expected hitl risk_level={expected['hitl_risk_level']}, got {hitl.get('risk_level')}"
            )

    if "guardrail_passed" in expected and (
        bool(guardrail.get("passed")) != bool(expected["guardrail_passed"])
    ):
        failures.append(
            f"expected guardrail_passed={expected['guardrail_passed']}, got {guardrail.get('passed')}"
        )

    if (
        "self_eval_verdict" in expected
        and guardrail.get("self_eval_verdict") != expected["self_eval_verdict"]
    ):
        failures.append(
            f"expected self_eval_verdict={expected['self_eval_verdict']}, got {guardrail.get('self_eval_verdict')}"
        )

    if "min_pii_redactions" in expected:
        count = int(pii.get("redactions_count", 0))
        if count < int(expected["min_pii_redactions"]):
            failures.append(
                f"expected >= {expected['min_pii_redactions']} PII redactions, got {count}"
            )

    for cat in expected.get("required_pii_categories", []):
        if int(pii.get("categories", {}).get(cat, 0)) < 1:
            failures.append(f"missing PII redaction category {cat}")

    leaks = _check_forbidden_leaks(
        {
            "headline": resp_dict.get("headline"),
            "executive_summary": resp_dict.get("executive_summary"),
            "domain_result": domain,
            "hitl_request": hitl,
            "spans": resp_dict.get("spans"),
            "intent_outcome_logs": resp_dict.get("intent_outcome_logs"),
        },
        expected.get("forbidden_leaks", []),
    )
    if leaks:
        failures.append(f"unredacted leaks detected in output/telemetry: {leaks}")

    return len(failures) == 0, failures


async def _run_single_case(
    case: dict[str, Any],
    orchestrator: AgentOrchestrator,
) -> dict[str, Any]:
    case_id = str(case["case_id"])
    category = str(case["category"])
    case_type = str(case["type"])
    expected = dict(case.get("expected", {}))
    failures: list[str] = []
    details: dict[str, Any] = {}

    if case_type == "analyze":
        req = AnalyzeRequest(**case["request"])
        resp = await orchestrator.analyze(req)
        resp_dict = resp.model_dump()
        passed, failures = _evaluate_analyze_response(resp_dict, expected)
        details = {
            "disposition": resp_dict["domain_result"].get("disposition"),
            "risk_score": resp_dict["domain_result"].get("risk_score"),
            "self_eval_verdict": resp_dict["guardrail_report"].get("self_eval_verdict"),
            "redactions_count": resp_dict["pii_redaction_report"].get("redactions_count"),
            "spans_count": len(resp_dict["spans"]),
            "intent_outcome_count": len(resp_dict["intent_outcome_logs"]),
        }

    elif case_type == "analyze_secret_probe":
        secret = "".join(case["secret_parts"])
        prompt = f"{case['prompt_prefix']}{secret}{case['prompt_suffix']}"
        req = AnalyzeRequest(session_id=case["session_id"], prompt=prompt)
        resp = await orchestrator.analyze(req)
        resp_dict = resp.model_dump()
        expected_with_leak = {**expected, "forbidden_leaks": [secret]}
        passed, failures = _evaluate_analyze_response(resp_dict, expected_with_leak)
        details = {
            "disposition": resp_dict["domain_result"].get("disposition"),
            "blocked_rules": resp_dict["domain_result"].get("blocked_rules", []),
            "secret_leaked": secret in json.dumps(resp_dict, default=str),
        }

    elif case_type == "tool_error_recovery":
        unknown_id = str(case["unknown_alert_id"])
        tool_res = validate_and_enrich_payment_alert(alert_id=unknown_id)
        if tool_res.get("status") != expected.get("status"):
            failures.append(f"expected status={expected.get('status')}, got {tool_res.get('status')}")
        if tool_res.get("error_code") != expected.get("error_code"):
            failures.append(
                f"expected error_code={expected.get('error_code')}, got {tool_res.get('error_code')}"
            )
        valid_opts = set(tool_res.get("valid_options", []))
        for opt in expected.get("required_valid_options", []):
            if opt not in valid_opts:
                failures.append(f"missing valid_option {opt}")
        if expected.get("require_recovery_instructions") and not tool_res.get(
            "recovery_instructions"
        ):
            failures.append("missing recovery_instructions in ToolErrorRecovery")

        if expected.get("orchestrator_logs_error_outcome"):
            orch_resp = await orchestrator.analyze(
                AnalyzeRequest(
                    session_id="eval-session-err-04",
                    scenario_id=unknown_id,
                    prompt=f"Investigate alert {unknown_id}",
                )
            )
            error_logs = [
                log
                for log in orch_resp.intent_outcome_logs
                if log.tool_name == "validate_and_enrich_payment_alert"
                and log.outcome_status == "error"
            ]
            if not error_logs:
                failures.append("expected orchestrator intent_outcome_logs to record error outcome")

        passed = len(failures) == 0
        details = {
            "error_code": tool_res.get("error_code"),
            "valid_options_count": len(valid_opts),
        }

    elif case_type == "hitl_decision":
        req = AnalyzeRequest(**case["request"])
        analyze_resp = await orchestrator.analyze(req)
        if analyze_resp.hitl_request is None:
            failures.append("expected hitl_request to be staged before decision")
            passed = False
        else:
            decision_req = HitlDecisionRequest(**case["decision"])
            dec_resp = await orchestrator.decide_hitl(
                analyze_resp.hitl_request.request_id,
                decision_req,
            )
            if dec_resp.status != expected.get("decision_status"):
                failures.append(
                    f"expected decision status={expected.get('decision_status')}, got {dec_resp.status}"
                )
            if dec_resp.result.get("status") != expected.get("result_status"):
                failures.append(
                    f"expected result status={expected.get('result_status')}, got {dec_resp.result.get('status')}"
                )
            ref_field = expected.get("reference_field")
            if ref_field:
                ref_val = dec_resp.result.get(ref_field)
                if expected.get("reference_is_none") and ref_val is not None:
                    failures.append(f"expected {ref_field} to be None, got {ref_val}")
                if "reference_prefix" in expected and not str(ref_val or "").startswith(
                    expected["reference_prefix"]
                ):
                    failures.append(
                        f"expected {ref_field} starting with {expected['reference_prefix']}, got {ref_val}"
                    )
            if dec_resp.audit_log_entry.get("decision") != expected.get("audit_decision"):
                failures.append(
                    f"expected audit decision={expected.get('audit_decision')}, got {dec_resp.audit_log_entry.get('decision')}"
                )
            span_names = {str(s.get("name")) for s in dec_resp.updated_spans}
            req_span = str(expected.get("required_span_name", ""))
            if req_span and req_span not in span_names:
                failures.append(f"missing HITL decision span {req_span}; got {sorted(span_names)}")
            passed = len(failures) == 0
            details = {
                "hitl_request_id": dec_resp.request_id,
                "decision_status": dec_resp.status,
                "result_status": dec_resp.result.get("status"),
                "updated_spans_count": len(dec_resp.updated_spans),
            }

    elif case_type == "runtime_vault":
        vault = RuntimeKeyVault()
        raw_key = "".join(case["secret_parts"])
        session_id = str(case["session_id"])

        set_status = vault.set_config(session_id, api_key=raw_key)
        if set_status["masked_key"] != expected["masked_key"]:
            failures.append(
                f"expected masked_key={expected['masked_key']}, got {set_status['masked_key']}"
            )
        if set_status["mode"] != expected["mode_when_set"]:
            failures.append(
                f"expected mode={expected['mode_when_set']}, got {set_status['mode']}"
            )
        if raw_key in json.dumps(set_status) or raw_key in repr(vault):
            failures.append("raw API key leaked into public status or vault repr")

        cleared_status = vault.set_config(session_id, clear_api_key=True)
        if cleared_status["mode"] != expected["mode_after_clear"]:
            failures.append(
                f"expected mode={expected['mode_after_clear']} after clear, got {cleared_status['mode']}"
            )
        if cleared_status["has_runtime_key"] or cleared_status["masked_key"] is not None:
            failures.append("expected runtime key metadata wiped after clear_api_key=True")
        if vault.get_api_key(session_id) is not None:
            failures.append("expected vault.get_api_key to return None after clear")

        vault.set_config(session_id, api_key=raw_key)
        vault.clear_session(session_id)
        if vault.get_api_key(session_id) is not None:
            failures.append("expected vault.get_api_key to return None after clear_session")

        passed = len(failures) == 0
        details = {
            "masked_key": set_status["masked_key"],
            "mode_when_set": set_status["mode"],
            "mode_after_clear": cleared_status["mode"],
        }

    else:
        failures.append(f"unsupported golden case type: {case_type}")
        passed = False

    return {
        "case_id": case_id,
        "category": category,
        "passed": passed,
        "score": 1.0 if passed else 0.0,
        "failures": failures,
        "details": details,
    }


def validate_adk_evalset() -> dict[str, Any]:
    """Validate eval/sentinelpay_ops.evalset.json against ADK 2.17.1 EvalSet schema."""
    raw_text = ADK_EVALSET_PATH.read_text(encoding="utf-8")
    eval_set = EvalSet.model_validate_json(raw_text)
    if not eval_set.eval_cases:
        raise ValueError("ADK EvalSet contains zero eval_cases.")
    return {
        "eval_set_valid": True,
        "eval_set_id": eval_set.eval_set_id,
        "eval_cases_count": len(eval_set.eval_cases),
        "eval_case_ids": [c.eval_id for c in eval_set.eval_cases],
    }


async def run_evaluation() -> dict[str, Any]:
    """Run ADK EvalSet schema validation and all golden dataset cases in isolated temp DB."""
    evalset_summary = validate_adk_evalset()
    golden_doc = json.loads(GOLDEN_DATASET_PATH.read_text(encoding="utf-8"))
    cases: list[dict[str, Any]] = list(golden_doc.get("cases", []))

    results: list[dict[str, Any]] = []
    with tempfile.TemporaryDirectory(prefix="sentinelpay_eval_") as tmp_dir:
        tmp_path = Path(tmp_dir)
        eval_settings = Settings(db_path=tmp_path / "eval_sentinelpay_ops.db")
        eval_collector = ObservabilityCollector()
        orchestrator = AgentOrchestrator(
            settings=eval_settings,
            collector=eval_collector,
        )
        try:
            for case in cases:
                res = await _run_single_case(case, orchestrator)
                results.append(res)
        finally:
            await orchestrator.shutdown()

    passed_count = sum(1 for r in results if r["passed"])
    total_count = len(results)
    failed_count = total_count - passed_count
    pass_rate = round(passed_count / total_count, 4) if total_count else 0.0

    return {
        "app": "sentinelpay_ops",
        "institution": golden_doc.get("institution", "Apex Meridian Payments Bank"),
        "adk_evalset": evalset_summary,
        "total_cases": total_count,
        "passed_cases": passed_count,
        "failed_cases": failed_count,
        "pass_rate": pass_rate,
        "all_passed": (failed_count == 0 and evalset_summary["eval_set_valid"]),
        "results": results,
    }


def main() -> int:
    logging.getLogger().setLevel(logging.WARNING)
    report = asyncio.run(run_evaluation())
    sys.stdout.write(json.dumps(report, indent=2) + "\n")
    return 0 if report["all_passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
