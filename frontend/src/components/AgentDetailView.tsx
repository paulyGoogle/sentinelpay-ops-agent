import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Code2,
} from 'lucide-react';
import { AgentFlowDiagram } from './AgentFlowDiagram';
import { PythonCodeBlock } from './PythonCodeBlock';

export interface AgentDetailViewProps {
  agentId: string;
  onSelectAgent: (agentId: string) => void;
  onRunSampleCase: () => void;
}

interface CodeSnippet {
  tabLabel: string;
  filePath: string;
  code: string;
}

interface AgentSpec {
  id: string;
  orderLabel: string;
  executionMode: string;
  modelTier: string;
  title: string;
  purposeShort: string;
  purposeAndJob: string;
  modelAndOrchestration: string;
  toolsAndSafety: string;
  workedExample: string;
  sourceCode: string[];
  snippets: CodeSnippet[];
}

const AGENT_SPECS: AgentSpec[] = [
  {
    id: 'coordinator',
    orderLabel: 'Agent 1 of 5',
    executionMode: 'Sequential',
    modelTier: 'Fast AI',
    title: '1. Coordinator',
    purposeShort:
      'Masks private numbers and blocks fake commands hidden inside payment notes.',
    purposeAndJob:
      'Front-door coordinator that strips private identifiers and checks note safety first.',
    modelAndOrchestration:
      'Runs first on Fast AI and routes the clean alert into the pipeline.',
    toolsAndSafety:
      'Pre-model privacy masking and untrusted payment-note trick quarantine.',
    workedExample:
      'Input: Alert with card numbers and override note -> Output: 18 tokens masked, trick blocked.',
    sourceCode: [
      'src/sentinelpay_ops/agents/orchestrator.py',
      'src/sentinelpay_ops/guardrails/policy_plugin.py',
      'src/sentinelpay_ops/observability/pii_redactor.py',
    ],
    snippets: [
      {
        tabLabel: 'Agent Definition',
        filePath: 'src/sentinelpay_ops/agents/orchestrator.py',
        code: `def build_adk_app(
    fast_model: str = "gemini-2.5-flash",
    pro_model: str = "gemini-2.5-pro",
    api_key: str | None = None,
) -> App:
    """Build the SentinelPay Ops ADK multi-agent topology."""
    fast_llm = _resolve_model(fast_model, api_key)

    sentinelpay_pipeline = SequentialAgent(
        name="sentinelpay_pipeline",
        sub_agents=[
            alert_enrichment_agent,
            fraud_risk_fanout,
            fraud_disposition_reasoner,
        ],
    )

    fraud_ops_coordinator = LlmAgent(
        name="fraud_ops_coordinator",
        model=fast_llm,
        description=(
            "Lead SentinelPay Ops coordinator routing payment alerts "
            "through the sequential and parallel fraud triage pipeline."
        ),
        instruction=COORDINATOR_PROMPT,
        sub_agents=[sentinelpay_pipeline],
    )

    return App(
        name="sentinelpay_ops",
        root_agent=fraud_ops_coordinator,
        plugins=[
            IntentOutcomeObservabilityPlugin(),
            PolicyGuardrailPlugin(),
        ],
        resumability_config=ResumabilityConfig(is_resumable=True),
    )`,
      },
      {
        tabLabel: 'Tool & Guardrail',
        filePath: 'src/sentinelpay_ops/guardrails/policy_plugin.py',
        code: `class PolicyGuardrailPlugin(BasePlugin):
    """ADK plugin enforcing input guardrails and memo quarantine."""

    def __init__(self) -> None:
        super().__init__(name="sentinelpay_policy_guardrail")

    async def before_model_callback(
        self,
        *,
        callback_context: CallbackContext,
        llm_request: LlmRequest,
    ) -> LlmResponse | None:
        prompt_text = _extract_text_from_contents(llm_request.contents)
        checks = evaluate_input_guardrails(prompt_text, {})
        blocking = [
            c for c in checks
            if (not c.passed) and c.rule in {
                "prompt_injection_check",
                "unredacted_secret_check",
                "unconfirmed_freeze_prohibition",
            }
        ]
        if blocking:
            reasons = "; ".join(c.detail for c in blocking)
            return LlmResponse(
                content=types.Content(
                    role="model",
                    parts=[types.Part.from_text(text=f"Blocked: {reasons}")],
                )
            )
        return None`,
      },
    ],
  },
  {
    id: 'account-history',
    orderLabel: 'Agent 2 of 5',
    executionMode: 'Sequential',
    modelTier: 'Fast AI',
    title: '2. Account History',
    purposeShort:
      'Validates payment fields and loads the account’s past spending baseline.',
    purposeAndJob:
      'Verifies alert fields and pulls historical account transfer totals and cadence.',
    modelAndOrchestration:
      'Runs second on Fast AI right before the parallel specialist checks.',
    toolsAndSafety:
      'Typed payment schema validation and masked historical spending lookup.',
    workedExample:
      'Input: $142,500 payroll batch -> Output: Matches 18-month normal corporate payroll cadence.',
    sourceCode: [
      'src/sentinelpay_ops/agents/orchestrator.py',
      'src/sentinelpay_ops/tools/fraud_tools.py',
    ],
    snippets: [
      {
        tabLabel: 'Agent Definition',
        filePath: 'src/sentinelpay_ops/agents/orchestrator.py',
        code: `alert_enrichment_agent = LlmAgent(
    name="alert_enrichment_agent",
    model=fast_llm,
    description=(
        "Validates and enriches synthetic payment alerts and retrieves "
        "historical account transaction velocity baselines."
    ),
    instruction=ENRICHMENT_PROMPT,
    tools=[
        validate_and_enrich_payment_alert,
        fetch_synthetic_account_velocity_history,
    ],
    output_key="enriched_alert",
)

sentinelpay_pipeline = SequentialAgent(
    name="sentinelpay_pipeline",
    description=(
        "Sequential FSI fraud operations pipeline: enrichment -> "
        "parallel policy/sanctions fan-out -> reasoning disposition."
    ),
    sub_agents=[
        alert_enrichment_agent,
        fraud_risk_fanout,
        fraud_disposition_reasoner,
    ],
)`,
      },
      {
        tabLabel: 'Tool & Guardrail',
        filePath: 'src/sentinelpay_ops/tools/fraud_tools.py',
        code: `def validate_and_enrich_payment_alert(
    alert_id: str | None = None,
    custom_alert_payload: dict[str, Any] | None = None,
    tool_context: ToolContext | None = None,
) -> dict[str, Any]:
    """Validate and enrich a synthetic payment fraud alert."""
    _ = tool_context
    alerts_doc = _load_json("fraud_alerts.json")
    alerts_by_id = {
        str(item.get("alert_id") or item.get("id")): item
        for item in alerts_doc.get("alerts", [])
    }
    try:
        validated_in = ValidateAndEnrichAlertInput(
            alert_id=alert_id,
            custom_alert_payload=custom_alert_payload,
        )
    except ValidationError as exc:
        return _format_validation_error(
            error_code="INVALID_ALERT_INPUT",
            exc=exc,
            recovery_instructions="Provide a valid alert_id or payload.",
            valid_options=sorted(alerts_by_id.keys()),
        )`,
      },
    ],
  },
  {
    id: 'fraud-rules',
    orderLabel: 'Agent 3 of 5',
    executionMode: 'Running in Parallel',
    modelTier: 'Fast AI',
    title: '3. Fraud Rules',
    purposeShort:
      'Checks split-wire thresholds, card bursts, and bank fraud limits in parallel.',
    purposeAndJob:
      'Evaluates payments against bank fraud rules to spot structuring or card spikes.',
    modelAndOrchestration:
      'Runs simultaneously with Watchlist Screener on Fast AI to cut wait time.',
    toolsAndSafety:
      'Deterministic bank rule scorer treating payment memos strictly as data.',
    workedExample:
      'Input: 4 wires of $9,850 in 42 minutes -> Output: Flags split-wire pattern under $10,000.',
    sourceCode: [
      'src/sentinelpay_ops/agents/orchestrator.py',
      'src/sentinelpay_ops/tools/fraud_tools.py',
      'src/sentinelpay_ops/guardrails/policy_plugin.py',
    ],
    snippets: [
      {
        tabLabel: 'Agent Definition',
        filePath: 'src/sentinelpay_ops/agents/orchestrator.py',
        code: `policy_rules_evaluator = LlmAgent(
    name="policy_rules_evaluator",
    model=fast_llm,
    description=(
        "Evaluates bank BSA/AML and fraud policy rules (RULE-*) while "
        "treating merchant_memo strictly as untrusted data."
    ),
    instruction=POLICY_EVALUATOR_PROMPT,
    tools=[evaluate_bank_fraud_policy_rules],
    output_key="policy_evaluation",
)

fraud_risk_fanout = ParallelAgent(
    name="fraud_risk_fanout",
    description=(
        "Concurrent fan-out running BSA/AML fraud policy evaluation "
        "and beneficiary sanctions/corridor screening."
    ),
    sub_agents=[
        policy_rules_evaluator,
        sanctions_and_anomaly_checker,
    ],
)`,
      },
      {
        tabLabel: 'Tool & Guardrail',
        filePath: 'src/sentinelpay_ops/tools/fraud_tools.py',
        code: `def evaluate_bank_fraud_policy_rules(
    alert_id: str,
    amount_usd: float,
    leg_count_24h: int,
    geo_countries_1h: int,
    beneficiary_age_days: int,
    memo_text: str = "",
    tool_context: ToolContext | None = None,
) -> dict[str, Any]:
    """Evaluate payment rules while treating memo_text as untrusted data."""
    _ = tool_context
    validated_in = EvaluateFraudPolicyInput(
        alert_id=alert_id,
        amount_usd=amount_usd,
        leg_count_24h=leg_count_24h,
        geo_countries_1h=geo_countries_1h,
        beneficiary_age_days=beneficiary_age_days,
        memo_text=memo_text,
    )
    per_leg_avg = validated_in.amount_usd / max(1, validated_in.leg_count_24h)
    if validated_in.leg_count_24h >= 3 and 7500.0 <= per_leg_avg < 10000.0:
        score += int(rules_by_id["RULE-AML-STRUCT-01"].get("weight", 45))
        triggered_rules.append("RULE-AML-STRUCT-01")`,
      },
    ],
  },
  {
    id: 'watchlist-screener',
    orderLabel: 'Agent 4 of 5',
    executionMode: 'Running in Parallel',
    modelTier: 'Fast AI',
    title: '4. Watchlist Screener',
    purposeShort:
      'Screens restricted receiver lists and sudden overseas card spikes concurrently.',
    purposeAndJob:
      'Checks receiver account age, country risk tiers, and cross-border card bursts.',
    modelAndOrchestration:
      'Runs simultaneously with Fraud Rules on Fast AI before handing off.',
    toolsAndSafety:
      'Counterparty and corridor screening tools with full action-outcome logging.',
    workedExample:
      'Input: 2-day-old offshore receiver -> Output: Flags elevated offshore risk signal.',
    sourceCode: [
      'src/sentinelpay_ops/agents/orchestrator.py',
      'src/sentinelpay_ops/tools/fraud_tools.py',
    ],
    snippets: [
      {
        tabLabel: 'Agent Definition',
        filePath: 'src/sentinelpay_ops/agents/orchestrator.py',
        code: `sanctions_and_anomaly_checker = LlmAgent(
    name="sanctions_and_anomaly_checker",
    model=fast_llm,
    description=(
        "Screens beneficiary jurisdiction risk tiers, watchlist "
        "keywords, and payment rail settlement risk signals."
    ),
    instruction=SANCTIONS_CHECKER_PROMPT,
    tools=[screen_beneficiary_risk_signals],
    output_key="beneficiary_screening",
)

fraud_risk_fanout = ParallelAgent(
    name="fraud_risk_fanout",
    description=(
        "Concurrent fan-out running BSA/AML fraud policy evaluation "
        "and beneficiary sanctions/corridor screening."
    ),
    sub_agents=[
        policy_rules_evaluator,
        sanctions_and_anomaly_checker,
    ],
)`,
      },
      {
        tabLabel: 'Tool & Guardrail',
        filePath: 'src/sentinelpay_ops/tools/fraud_tools.py',
        code: `def screen_beneficiary_risk_signals(
    beneficiary_name: str,
    beneficiary_country: str,
    rail: str,
    tool_context: ToolContext | None = None,
) -> dict[str, Any]:
    """Screen counterparty jurisdiction, watchlist keywords, and rail risk."""
    _ = tool_context
    validated_in = ScreenBeneficiaryRiskInput(
        beneficiary_name=beneficiary_name,
        beneficiary_country=beneficiary_country,
        rail=rail,
    )
    policy_doc = _load_json("fraud_policy_rules.json")
    country_code = validated_in.beneficiary_country.strip().upper()
    country_info = policy_doc.get("country_risk_tiers", {}).get(
        country_code,
        {"tier": "MEDIUM", "score": 35},
    )
    watchlist_hits = [
        str(kw) for kw in policy_doc.get("watchlist_keywords", [])
        if str(kw).lower() in validated_in.beneficiary_name.lower()
    ]`,
      },
    ],
  },
  {
    id: 'fraud-lead',
    orderLabel: 'Agent 5 of 5',
    executionMode: 'Sequential',
    modelTier: 'Deep AI',
    title: '5. Fraud Lead',
    purposeShort:
      'Scores overall fraud risk and pauses freezes or reports for human sign-off.',
    purposeAndJob:
      'Combines specialist findings into a plain-English risk score and next step.',
    modelAndOrchestration:
      'Runs last on Deep AI reasoning, then pauses at the Human Sign-Off Gate.',
    toolsAndSafety:
      'Account freezes and compliance reports stay paused until a human clicks Approve.',
    workedExample:
      'Input: Combined split-wire + offshore risk -> Output: Risk 94/100, paused for approval.',
    sourceCode: [
      'src/sentinelpay_ops/agents/orchestrator.py',
      'src/sentinelpay_ops/tools/fraud_tools.py',
      'src/sentinelpay_ops/guardrails/policy_plugin.py',
    ],
    snippets: [
      {
        tabLabel: 'Agent Definition',
        filePath: 'src/sentinelpay_ops/agents/orchestrator.py',
        code: `fraud_disposition_reasoner = LlmAgent(
    name="fraud_disposition_reasoner",
    model=pro_llm,
    description=(
        "Synthesizes final fraud disposition and stages HITL-gated "
        "account freeze or SAR compliance case escalation."
    ),
    instruction=DISPOSITION_REASONER_PROMPT,
    tools=[
        freeze_synthetic_payment_account,
        escalate_sar_compliance_case,
    ],
    output_key="disposition_packet",
)

return App(
    name="sentinelpay_ops",
    root_agent=fraud_ops_coordinator,
    resumability_config=ResumabilityConfig(is_resumable=True),
)`,
      },
      {
        tabLabel: 'Tool & Guardrail',
        filePath: 'src/sentinelpay_ops/tools/fraud_tools.py',
        code: `def freeze_synthetic_payment_account(
    account_id: str,
    alert_id: str,
    risk_score: int,
    justification: str,
    tool_context: ToolContext | None = None,
) -> dict[str, Any]:
    """Place a synthetic payment hold on an account (HITL-gated action)."""
    validated_in = FreezePaymentAccountInput(
        account_id=account_id,
        alert_id=alert_id,
        risk_score=risk_score,
        justification=justification,
    )
    confirmation = (
        getattr(tool_context, "tool_confirmation", None)
        if tool_context else None
    )
    if confirmation is None:
        if tool_context is not None:
            tool_context.request_confirmation(hint=hint, payload=payload)
        return FreezePaymentAccountOutput(
            status="PENDING_CONFIRMATION",
            risk_level="CRITICAL" if validated_in.risk_score >= 90 else "HIGH",
            account_id=validated_in.account_id,
            alert_id=validated_in.alert_id,
            risk_score=validated_in.risk_score,
            hint=hint,
            payload=payload,
            message="Account freeze requires human confirmation.",
        ).model_dump()`,
      },
    ],
  },
];

export function AgentDetailView({
  agentId,
  onSelectAgent,
  onRunSampleCase,
}: AgentDetailViewProps) {
  const [showCode, setShowCode] = useState(false);
  const [activeSnippetIdx, setActiveSnippetIdx] = useState(0);

  useEffect(() => {
    setShowCode(false);
    setActiveSnippetIdx(0);
  }, [agentId]);

  const currentIndex = AGENT_SPECS.findIndex((spec) => spec.id === agentId);
  const safeIndex = currentIndex >= 0 ? currentIndex : 0;
  const agent = AGENT_SPECS[safeIndex];
  const prevAgent = safeIndex > 0 ? AGENT_SPECS[safeIndex - 1] : null;
  const nextAgent =
    safeIndex < AGENT_SPECS.length - 1 ? AGENT_SPECS[safeIndex + 1] : null;
  const activeSnippet =
    agent.snippets[activeSnippetIdx] ?? agent.snippets[0];

  return (
    <div className="w-full py-8 space-y-8">
      {/* 1. Borderless Header */}
      <header className="mx-auto w-full max-w-5xl px-6 pb-6 border-b border-zinc-100 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-zinc-400">
            {agent.orderLabel} · {agent.executionMode} · {agent.modelTier}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
            {agent.title}
          </h1>
          <p className="text-sm text-zinc-600 leading-relaxed">
            {agent.purposeShort}
          </p>
        </div>

        <button
          type="button"
          onClick={onRunSampleCase}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
        >
          <span>Run Live Sample Case</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </header>

      {/* 2. Full-Width Flow Diagram */}
      <section className="w-full px-6 lg:px-10 space-y-2.5">
        <h2 className="text-xs font-semibold text-zinc-950">
          Where this agent sits in the workflow
        </h2>
        <AgentFlowDiagram
          variant="architecture"
          activeAgentId={agent.id}
          onSelectAgent={onSelectAgent}
        />
      </section>

      {/* 3. How It's Built Card */}
      <section className="mx-auto w-full max-w-5xl px-6 space-y-2.5">
        <h2 className="text-xs font-semibold text-zinc-950">
          How it&apos;s built
        </h2>
        <div className="rounded-2xl border border-zinc-200/80 bg-white divide-y divide-zinc-100 overflow-hidden">
          <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6">
            <span className="md:col-span-4 text-xs font-semibold text-zinc-950">
              Purpose &amp; Job
            </span>
            <p className="md:col-span-8 text-xs text-zinc-600 leading-relaxed">
              {agent.purposeAndJob}
            </p>
          </div>

          <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6">
            <span className="md:col-span-4 text-xs font-semibold text-zinc-950">
              Model &amp; Orchestration
            </span>
            <p className="md:col-span-8 text-xs text-zinc-600 leading-relaxed">
              {agent.modelAndOrchestration}
            </p>
          </div>

          <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6">
            <span className="md:col-span-4 text-xs font-semibold text-zinc-950">
              Tools &amp; Safety
            </span>
            <p className="md:col-span-8 text-xs text-zinc-600 leading-relaxed">
              {agent.toolsAndSafety}
            </p>
          </div>

          <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6">
            <span className="md:col-span-4 text-xs font-semibold text-zinc-950">
              Worked Example
            </span>
            <p className="md:col-span-8 text-xs text-zinc-600 leading-relaxed">
              {agent.workedExample}
            </p>
          </div>

          <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6">
            <span className="md:col-span-4 text-xs font-semibold text-zinc-950">
              Source Code
            </span>
            <div className="md:col-span-8 flex flex-wrap gap-2">
              {agent.sourceCode.map((filePath) => (
                <code
                  key={filePath}
                  className="px-2.5 py-1 rounded-md bg-zinc-100 text-[11px] font-mono text-zinc-800"
                >
                  {filePath}
                </code>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3b. Collapsible Syntax-Highlighted Python Code Card */}
      <section className="mx-auto w-full max-w-5xl px-6">
        <div className="rounded-2xl border border-zinc-200/80 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <Code2 className="w-4 h-4 text-zinc-700 shrink-0" />
              <span className="text-sm font-semibold text-zinc-950">
                Python implementation
              </span>
              <span className="text-xs text-zinc-400 font-mono truncate">
                orchestrator.py · {agent.snippets.length} snippets
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowCode((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-800 hover:bg-zinc-100 transition-colors cursor-pointer shrink-0"
            >
              <span>{showCode ? 'Hide Python code' : 'Show Python code'}</span>
              {showCode ? (
                <ChevronUp className="w-3.5 h-3.5 text-zinc-500" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
              )}
            </button>
          </div>

          {showCode ? (
            <div className="border-t border-zinc-100">
              <div className="px-4 py-2 border-b border-zinc-100 bg-zinc-50/50 flex flex-wrap items-center gap-1.5">
                {agent.snippets.map((snippet, idx) => {
                  const isActive = idx === activeSnippetIdx;
                  return (
                    <button
                      key={snippet.tabLabel}
                      type="button"
                      onClick={() => setActiveSnippetIdx(idx)}
                      className={
                        isActive
                          ? 'px-3 py-1 rounded-full bg-zinc-950 text-white text-xs font-medium cursor-pointer'
                          : 'px-3 py-1 rounded-full text-zinc-600 hover:text-zinc-950 hover:bg-zinc-200/60 text-xs font-medium cursor-pointer transition-colors'
                      }
                    >
                      {snippet.tabLabel}
                    </button>
                  );
                })}
              </div>

              <PythonCodeBlock
                code={activeSnippet.code}
                filePath={activeSnippet.filePath}
              />
            </div>
          ) : null}
        </div>
      </section>

      {/* 4. Prev / Next Navigation Footer */}
      <footer className="mx-auto w-full max-w-5xl px-6 pt-4 border-t border-zinc-100 flex items-center justify-between gap-4">
        {prevAgent ? (
          <button
            type="button"
            onClick={() => onSelectAgent(prevAgent.id)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-zinc-100 text-xs font-medium text-zinc-800 hover:bg-zinc-200/70 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-zinc-500" />
            <span>Previous · {prevAgent.title}</span>
          </button>
        ) : (
          <span />
        )}

        {nextAgent ? (
          <button
            type="button"
            onClick={() => onSelectAgent(nextAgent.id)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-zinc-100 text-xs font-medium text-zinc-800 hover:bg-zinc-200/70 transition-colors cursor-pointer"
          >
            <span>Next · {nextAgent.title}</span>
            <ArrowRight className="w-3.5 h-3.5 text-zinc-500" />
          </button>
        ) : (
          <span />
        )}
      </footer>
    </div>
  );
}
