import { useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Play,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type {
  AnalyzeResponse,
  HitlDecisionRequest,
  HitlDecisionResponse,
  ScenarioItem,
} from '../types';
import {
  getPlainActionName,
  getPlainDisposition,
  getPlainHitlStatus,
  getPlainScenario,
  getPlainSeverityLabel,
} from '../utils/plainLabels';
import { PipelineStrip } from './PipelineStrip';
import { PiiDiffStrip } from './PiiDiffStrip';
import { HitlModal } from './HitlModal';

interface FraudTriageViewProps {
  scenarios: ScenarioItem[];
  selectedScenarioId: string | null;
  promptOverride: string;
  onChangePromptOverride: (val: string) => void;
  onRunTriage: () => Promise<void>;
  isRunning: boolean;
  analysis: AnalyzeResponse | null;
  hitlDecision: HitlDecisionResponse | null;
  onSubmitHitlDecision: (
    requestId: string,
    decision: HitlDecisionRequest,
  ) => Promise<void>;
  fastModel: string;
  proModel: string;
  error: string | null;
}

function asRecord(val: unknown): Record<string, unknown> | null {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return val as Record<string, unknown>;
  }
  return null;
}

function formatValue(val: unknown): string {
  if (val === null || val === undefined) {
    return '—';
  }
  if (typeof val === 'boolean') {
    return val ? 'Yes' : 'No';
  }
  if (typeof val === 'number') {
    return Number.isInteger(val) ? String(val) : val.toFixed(2);
  }
  if (typeof val === 'string') {
    return val;
  }
  return JSON.stringify(val);
}

function getDispositionBadgeClass(disposition: string): string {
  const upper = disposition.toUpperCase();
  if (
    upper.includes('FREEZE') ||
    upper.includes('BLOCK') ||
    upper.includes('SAR') ||
    upper.includes('CRITICAL')
  ) {
    return 'border-red-200 bg-red-50 text-red-800';
  }
  if (
    upper.includes('ESCALATE') ||
    upper.includes('CHALLENGE') ||
    upper.includes('HOLD') ||
    upper.includes('REVIEW')
  ) {
    return 'border-amber-200 bg-amber-50 text-amber-800';
  }
  return 'border-emerald-200 bg-emerald-50 text-emerald-800';
}

interface RuleRow {
  rule: string;
  severityOrStatus: string;
  detail: string;
  triggered: boolean;
}

function extractRuleRows(
  domainResult: Record<string, unknown>,
  analysis: AnalyzeResponse,
): RuleRow[] {
  const rows: RuleRow[] = [];

  const rawRules =
    domainResult.triggered_rules ??
    domainResult.policy_rules ??
    domainResult.rule_hits;

  if (Array.isArray(rawRules)) {
    for (const item of rawRules) {
      if (typeof item === 'string') {
        rows.push({
          rule: item,
          severityOrStatus: 'Flagged',
          detail: 'Matched payment safety rule threshold',
          triggered: true,
        });
      } else {
        const obj = asRecord(item);
        if (obj) {
          rows.push({
            rule: String(obj.rule ?? obj.rule_id ?? obj.name ?? 'Policy Rule'),
            severityOrStatus: String(
              obj.severity ??
                obj.status ??
                (obj.triggered === false ? 'Clear' : 'Flagged'),
            ),
            detail: String(obj.detail ?? obj.reason ?? obj.description ?? ''),
            triggered: obj.triggered !== false,
          });
        }
      }
    }
  }

  for (const check of analysis.guardrail_report?.policy_checks ?? []) {
    rows.push({
      rule: check.rule,
      severityOrStatus: check.passed ? 'Passed' : 'Blocked',
      detail: check.detail,
      triggered: !check.passed,
    });
  }

  return rows;
}

export function FraudTriageView({
  scenarios,
  selectedScenarioId,
  promptOverride,
  onChangePromptOverride,
  onRunTriage,
  isRunning,
  analysis,
  hitlDecision,
  onSubmitHitlDecision,
  fastModel,
  proModel,
  error,
}: FraudTriageViewProps) {
  const [hitlModalOpen, setHitlModalOpen] = useState(false);
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);

  const selectedScenario =
    scenarios.find((s) => s.id === selectedScenarioId) ?? null;
  const selectedPlain = selectedScenario
    ? getPlainScenario(selectedScenario)
    : null;

  const domain = analysis?.domain_result ?? {};

  const analyzedScenarioId =
    typeof domain.alert_id === 'string'
      ? domain.alert_id
      : typeof domain.scenario_id === 'string'
        ? domain.scenario_id
        : selectedScenarioId;
  const analyzedScenario =
    scenarios.find((s) => s.id === analyzedScenarioId) ?? selectedScenario;
  const analyzedPlain = analyzedScenario
    ? getPlainScenario(analyzedScenario)
    : null;

  const riskScoreRaw = domain.risk_score ?? domain.score;
  const riskScore =
    typeof riskScoreRaw === 'number'
      ? riskScoreRaw <= 1 && riskScoreRaw > 0
        ? Math.round(riskScoreRaw * 100)
        : Math.round(riskScoreRaw)
      : null;

  const disposition = String(
    domain.disposition ??
      domain.recommended_action ??
      domain.action ??
      (analysis ? 'REVIEW_COMPLETE' : 'PENDING'),
  );
  const plainDisposition = getPlainDisposition(disposition);

  const displayHeadline =
    analysis &&
    analyzedPlain &&
    !analysis.headline.toLowerCase().includes('blocked by')
      ? `${analyzedPlain.title}`
      : analysis?.headline ?? '';

  const promptInjectionDetected =
    domain.prompt_injection_detected === true ||
    domain.injection_detected === true;

  const injectionDetails =
    domain.prompt_injection_details ??
    domain.injection_findings ??
    domain.neutralized_payload ??
    domain.injection_vector ??
    null;

  const sanitizedTx =
    asRecord(domain.sanitized_transaction) ??
    asRecord(domain.transaction) ??
    asRecord(domain.alert_details) ??
    asRecord(domain.enrichment) ??
    asRecord(selectedScenario?.payload) ??
    null;

  const velocityObj =
    asRecord(domain.velocity_breakdown) ??
    asRecord(domain.velocity_metrics) ??
    asRecord(domain.velocity) ??
    null;

  const sanctionsObj =
    asRecord(domain.sanctions_check) ??
    asRecord(domain.sanctions) ??
    null;

  const ruleRows = analysis ? extractRuleRows(domain, analysis) : [];

  const hitl = analysis?.hitl_request ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-neutral-950">
            Payment Check &amp; Human Approval
          </h1>
          <p className="text-xs text-neutral-500 mt-1">
            Masks private customer numbers, blocks fake instructions hidden in
            payment notes, and waits for your approval before freezing any
            account.
          </p>
        </div>

        <button
          type="button"
          disabled={isRunning || (!selectedScenarioId && !promptOverride.trim())}
          onClick={() => void onRunTriage()}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-neutral-950 text-white text-xs font-medium hover:bg-neutral-800 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <Play className="w-3.5 h-3.5" />
          <span>{isRunning ? 'Checking Payment...' : 'Check Payment'}</span>
        </button>
      </div>

      {error ? (
        <div className="p-3.5 rounded-xl border border-red-200 bg-red-50 text-xs text-red-800">
          {error}
        </div>
      ) : null}

      <section className="rounded-xl border border-neutral-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0 flex-1">
            {selectedPlain && selectedScenario ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-neutral-950">
                    {selectedPlain.title}
                  </span>
                  <span className="px-2 py-0.5 rounded-full border border-neutral-200 bg-stone-50 text-[10px] font-mono text-neutral-700">
                    {getPlainSeverityLabel(selectedScenario.severity)}
                  </span>
                  <span className="text-[11px] text-neutral-500">
                    {selectedPlain.tag}
                  </span>
                </div>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  {selectedPlain.summary}
                </p>
              </>
            ) : (
              <p className="text-xs text-neutral-500">
                Choose a payment alert in the left sidebar to inspect and run.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowCustomInput((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-neutral-200 bg-stone-50 text-xs font-medium text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 transition-colors cursor-pointer shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-neutral-500" />
            <span>Customize input (optional)</span>
            {showCustomInput ? (
              <ChevronDown className="w-3.5 h-3.5 text-neutral-400" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
            )}
          </button>
        </div>

        {showCustomInput ? (
          <div className="pt-2 border-t border-neutral-100 space-y-1.5">
            <label
              htmlFor="custom-memo-prompt"
              className="block text-xs font-medium text-neutral-900"
            >
              Custom Payment Note or Test Message
            </label>
            <textarea
              id="custom-memo-prompt"
              rows={2}
              value={promptOverride}
              onChange={(e) => onChangePromptOverride(e.target.value)}
              placeholder="Optional: test a custom payment note, fake card/SSN numbers, or a hidden override instruction..."
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-stone-50 text-xs font-mono text-neutral-950 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-950 focus:bg-white"
            />
          </div>
        ) : null}
      </section>

      <PipelineStrip
        steps={analysis?.agent_steps ?? []}
        isRunning={isRunning}
        fastModel={analysis?.models_used?.fast ?? fastModel}
        proModel={analysis?.models_used?.pro ?? proModel}
      />

      {analysis && promptInjectionDetected ? (
        <section
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3"
        >
          <AlertOctagon className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
          <div className="space-y-1 flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold tracking-tight text-amber-950">
                Hidden Payment-Note Trick Blocked
              </p>
              <span className="px-2 py-0.5 rounded-full border border-amber-300 bg-white text-[10px] font-mono font-medium text-amber-900">
                NOTE QUARANTINED
              </span>
            </div>
            <p className="text-xs text-amber-900 leading-relaxed">
              Fake instructions hidden inside the payment note were isolated and
              ignored before the AI scored this payment.
            </p>
            {injectionDetails ? (
              <p className="text-[11px] font-mono text-amber-950 bg-white/80 border border-amber-200 rounded-md px-2.5 py-1.5 mt-1.5 break-all">
                {typeof injectionDetails === 'string'
                  ? injectionDetails
                  : JSON.stringify(injectionDetails)}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      {hitl ? (
        <section
          className={
            hitl.status === 'PENDING_CONFIRMATION'
              ? 'rounded-xl border border-neutral-950 bg-stone-50 p-4'
              : 'rounded-xl border border-neutral-200 bg-white p-4'
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              {hitl.status === 'PENDING_CONFIRMATION' ? (
                <ShieldAlert className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold tracking-tight text-neutral-950">
                    Human Approval Required: {getPlainActionName(hitl.action_name)}
                  </span>
                  <span
                    className={
                      hitl.risk_level === 'CRITICAL'
                        ? 'px-2 py-0.5 rounded-full border border-red-200 bg-red-50 text-[10px] font-mono font-medium text-red-800'
                        : 'px-2 py-0.5 rounded-full border border-amber-200 bg-amber-50 text-[10px] font-mono font-medium text-amber-800'
                    }
                  >
                    {getPlainSeverityLabel(hitl.risk_level)}
                  </span>
                  <span className="px-2 py-0.5 rounded-full border border-neutral-200 bg-white text-[10px] font-mono text-neutral-700">
                    {getPlainHitlStatus(hitl.status)}
                  </span>
                </div>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  {hitl.hint}
                </p>
              </div>
            </div>

            {hitl.status === 'PENDING_CONFIRMATION' ? (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setHitlModalOpen(true)}
                  className="px-4 py-1.5 rounded-full border border-neutral-200 bg-white text-xs font-medium text-neutral-900 hover:bg-neutral-50 cursor-pointer"
                >
                  View Details
                </button>
                <button
                  type="button"
                  onClick={() => setHitlModalOpen(true)}
                  className="px-4 py-1.5 rounded-full bg-neutral-950 text-white text-xs font-medium hover:bg-neutral-800 cursor-pointer"
                >
                  Approve or Reject
                </button>
              </div>
            ) : null}
          </div>

          {hitlDecision ? (
            <div className="mt-3 pt-3 border-t border-neutral-200 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-neutral-200 bg-stone-50 p-2.5">
                <p className="text-[11px] font-medium text-neutral-500 mb-1">
                  Action Result
                </p>
                <pre className="font-mono text-[11px] text-neutral-900 whitespace-pre-wrap break-all">
                  {JSON.stringify(hitlDecision.result, null, 2)}
                </pre>
              </div>
              <div className="rounded-lg border border-neutral-200 bg-stone-50 p-2.5">
                <p className="text-[11px] font-medium text-neutral-500 mb-1">
                  Audit Log Entry
                </p>
                <pre className="font-mono text-[11px] text-neutral-900 whitespace-pre-wrap break-all">
                  {JSON.stringify(hitlDecision.audit_log_entry, null, 2)}
                </pre>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {analysis ? (
        <>
          <section className="rounded-xl border border-neutral-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-neutral-200">
              <div className="space-y-1 max-w-2xl">
                <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                  {analysis.mode === 'live' ? 'Live Gemini Review' : 'Demo Mode Review'}
                </p>
                <h2 className="text-base font-semibold tracking-tight text-neutral-950">
                  {displayHeadline}
                </h2>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {riskScore !== null ? (
                  <div className="px-3.5 py-2 rounded-lg border border-neutral-200 bg-stone-50 text-right">
                    <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                      Risk Score
                    </p>
                    <p className="text-lg font-semibold font-mono text-neutral-950 leading-tight">
                      {riskScore}
                      <span className="text-xs font-normal text-neutral-400">
                        /100
                      </span>
                    </p>
                  </div>
                ) : null}

                <div className="text-right">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 mb-1">
                    Recommended Action
                  </p>
                  <span
                    className={`inline-flex items-center px-3 py-1 rounded-full border text-xs font-medium ${getDispositionBadgeClass(
                      disposition,
                    )}`}
                  >
                    {plainDisposition.label}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-4 grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-8 space-y-2">
                <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                  Why It Was Flagged
                </p>
                <p className="text-xs text-neutral-800 leading-relaxed whitespace-pre-line">
                  {analysis.executive_summary}
                </p>
              </div>

              <div className="lg:col-span-4 rounded-lg border border-neutral-200 bg-stone-50 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-950">
                    <Sparkles className="w-3.5 h-3.5 text-neutral-700" />
                    Safety Self-Check
                  </span>
                  <span
                    className={
                      analysis.guardrail_report.passed
                        ? 'inline-flex items-center gap-1 text-[11px] font-mono text-emerald-700'
                        : 'inline-flex items-center gap-1 text-[11px] font-mono text-red-700'
                    }
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {analysis.guardrail_report.passed ? 'PASSED' : 'FLAGGED'}
                  </span>
                </div>
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-neutral-500">Confidence</span>
                  <span className="font-mono font-semibold text-neutral-950">
                    {(analysis.guardrail_report.self_eval_score * 100).toFixed(0)}
                    %
                  </span>
                </div>
                <p className="text-[11px] text-neutral-600 leading-relaxed">
                  {analysis.guardrail_report.self_eval_verdict}
                </p>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-neutral-100">
              <button
                type="button"
                onClick={() => setShowTechnicalDetails((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-neutral-500 hover:text-neutral-900 cursor-pointer"
              >
                {showTechnicalDetails ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
                <span>Technical details</span>
              </button>
              {showTechnicalDetails ? (
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-neutral-500 bg-stone-50 border border-neutral-200 rounded-lg px-3 py-2">
                  <span>scenario_id={analyzedScenarioId ?? 'custom'}</span>
                  <span>run_id={analysis.run_id}</span>
                  <span>trace_id={analysis.trace_id}</span>
                  <span>mode={analysis.mode}</span>
                </div>
              ) : null}
            </div>
          </section>

          <PiiDiffStrip report={analysis.pii_redaction_report} variant="compact" />

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <section className="xl:col-span-5 rounded-xl border border-neutral-200 bg-white overflow-hidden">
              <div className="px-4 py-3 border-b border-neutral-200 bg-stone-50 flex items-center justify-between">
                <h3 className="text-xs font-semibold tracking-tight text-neutral-950">
                  Cleaned Payment Details
                </h3>
                <span className="text-[11px] font-mono text-neutral-500">
                  Private Data Masked
                </span>
              </div>

              {sanitizedTx ? (
                <div className="divide-y divide-neutral-100">
                  {Object.entries(sanitizedTx).map(([key, val]) => (
                    <div
                      key={key}
                      className="px-4 py-2.5 flex items-start justify-between gap-4 text-xs"
                    >
                      <span className="font-mono text-neutral-500 shrink-0">
                        {key}
                      </span>
                      <span className="font-mono text-neutral-950 text-right break-all">
                        {formatValue(val)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 text-xs text-neutral-500">
                  No structured payment fields returned.
                </div>
              )}
            </section>

            <section className="xl:col-span-7 rounded-xl border border-neutral-200 bg-white overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-neutral-200 bg-stone-50 flex items-center justify-between">
                <h3 className="text-xs font-semibold tracking-tight text-neutral-950">
                  Safety Rules &amp; Account Patterns
                </h3>
                <span className="text-[11px] font-mono text-neutral-500">
                  {ruleRows.length} check{ruleRows.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-neutral-200 text-[11px] font-medium uppercase tracking-wider text-neutral-400 bg-white">
                      <th className="py-2.5 px-4">Rule Checked</th>
                      <th className="py-2.5 px-3">Result</th>
                      <th className="py-2.5 px-4">What Was Found</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 text-xs">
                    {ruleRows.length > 0 ? (
                      ruleRows.map((row, idx) => (
                        <tr key={`${row.rule}-${idx}`} className="hover:bg-stone-50/70">
                          <td className="py-2.5 px-4 font-mono font-medium text-neutral-950 whitespace-nowrap">
                            {row.rule}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={
                                row.triggered
                                  ? 'px-2 py-0.5 rounded-full border border-amber-200 bg-amber-50 text-[10px] font-mono font-medium text-amber-800'
                                  : 'px-2 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-[10px] font-mono font-medium text-emerald-800'
                              }
                            >
                              {row.severityOrStatus}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-neutral-700 leading-relaxed">
                            {row.detail || '—'}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={3}
                          className="py-4 px-4 text-xs text-neutral-500 text-center"
                        >
                          No rule hits recorded.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {velocityObj || sanctionsObj ? (
                <div className="p-4 border-t border-neutral-200 bg-stone-50/60 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {Object.entries(velocityObj ?? {}).map(([k, v]) => (
                    <div
                      key={`vel-${k}`}
                      className="rounded-lg border border-neutral-200 bg-white p-2.5"
                    >
                      <p className="text-[10px] font-mono text-neutral-500 truncate">
                        {k}
                      </p>
                      <p className="text-xs font-mono font-semibold text-neutral-950 mt-0.5 truncate">
                        {formatValue(v)}
                      </p>
                    </div>
                  ))}
                  {Object.entries(sanctionsObj ?? {}).map(([k, v]) => (
                    <div
                      key={`sanc-${k}`}
                      className="rounded-lg border border-neutral-200 bg-white p-2.5"
                    >
                      <p className="text-[10px] font-mono text-neutral-500 truncate">
                        watchlist.{k}
                      </p>
                      <p className="text-xs font-mono font-semibold text-neutral-950 mt-0.5 truncate">
                        {formatValue(v)}
                      </p>
                    </div>
                  ))}
                </div>
              ) : null}
            </section>
          </div>
        </>
      ) : (
        <section className="rounded-xl border border-dashed border-neutral-300 bg-stone-50/50 p-10 text-center space-y-2">
          <p className="text-sm font-semibold tracking-tight text-neutral-950">
            Click a payment alert in the left sidebar to run an automatic check
          </p>
          <p className="text-xs text-neutral-500 max-w-lg mx-auto leading-relaxed">
            SentinelPay will mask any private customer numbers, run parallel
            safety and watchlist checks, block hidden payment-note tricks, and
            ask for your approval before taking high-risk action.
          </p>
        </section>
      )}

      <HitlModal
        hitlRequest={hitl}
        isOpen={hitlModalOpen}
        onClose={() => setHitlModalOpen(false)}
        onDecide={async (decision) => {
          if (!hitl) {
            return;
          }
          await onSubmitHitlDecision(hitl.request_id, decision);
        }}
      />
    </div>
  );
}
