import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Play,
  ShieldAlert,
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

function getSeverityDotClass(severity: string): string {
  const upper = severity.toUpperCase();
  if (upper === 'CRITICAL') {
    return 'bg-rose-500';
  }
  if (upper === 'HIGH') {
    return 'bg-amber-500';
  }
  if (upper === 'LOW' || upper === 'PASS' || upper === 'CLEAR') {
    return 'bg-emerald-500';
  }
  return 'bg-zinc-400';
}

function getCompactActionLabel(disposition: string): string {
  const upper = disposition.toUpperCase();
  if (upper === 'HOLD_AND_ESCALATE_SAR') {
    return 'Hold & File Report';
  }
  if (
    upper === 'FREEZE_ACCOUNT_RECOMMENDED' ||
    upper === 'FREEZE_ACCOUNT_AND_REVIEW'
  ) {
    return 'Freeze & Review';
  }
  if (upper === 'CLEAR_BASELINE') {
    return 'Clear Payment';
  }
  return getPlainDisposition(disposition).label;
}

function getFindingBadgeClass(status: string, triggered: boolean): string {
  const upper = status.toUpperCase();
  if (
    upper.includes('CRITICAL') ||
    upper.includes('HIGH') ||
    upper.includes('BLOCK')
  ) {
    return 'bg-rose-50 text-rose-700';
  }
  if (triggered || upper.includes('FLAG') || upper.includes('WARN') || upper.includes('MEDIUM')) {
    return 'bg-amber-50 text-amber-700';
  }
  return 'bg-emerald-50 text-emerald-700';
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
            rule: String(obj.rule ?? obj.rule_id ?? obj.name ?? 'Safety Rule'),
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
  const [inlineNote, setInlineNote] = useState('');
  const [inlineSubmitting, setInlineSubmitting] = useState(false);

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

  const headerScenario = analyzedScenario ?? selectedScenario;
  const headerPlain = analyzedPlain ?? selectedPlain;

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

  const promptInjectionDetected =
    domain.prompt_injection_detected === true ||
    domain.injection_detected === true;

  const sanitizedTx =
    asRecord(domain.sanitized_transaction) ??
    asRecord(domain.transaction) ??
    asRecord(domain.alert_details) ??
    asRecord(domain.enrichment) ??
    asRecord(selectedScenario?.payload) ??
    null;

  const ruleRows = analysis ? extractRuleRows(domain, analysis) : [];
  const hitl = analysis?.hitl_request ?? null;

  const handleInlineHitl = async (approved: boolean) => {
    if (!hitl) {
      return;
    }
    setInlineSubmitting(true);
    try {
      await onSubmitHitlDecision(hitl.request_id, {
        approved,
        reviewer_note:
          inlineNote.trim() ||
          (approved
            ? 'Verified findings and approved action.'
            : 'Rejected action after manual review.'),
        reviewer_role: 'Operations Reviewer',
      });
    } finally {
      setInlineSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* ZONE 1: Borderless Header */}
      <header className="pb-6 border-b border-zinc-100 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            {headerScenario ? (
              <div className="inline-flex items-center gap-2 text-xs font-medium text-zinc-500">
                <span
                  className={`w-2 h-2 rounded-full ${getSeverityDotClass(
                    headerScenario.severity,
                  )}`}
                />
                <span>{getPlainSeverityLabel(headerScenario.severity)}</span>
              </div>
            ) : null}

            <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
              {headerPlain?.title ?? 'Payment Check'}
            </h1>
            <p className="text-sm text-zinc-600 leading-relaxed">
              {headerPlain?.summary ??
                'Choose a sample case in the left sidebar to inspect fraud risk and approve next steps.'}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShowCustomInput((prev) => !prev)}
              className="text-xs font-medium text-zinc-500 hover:text-zinc-950 transition-colors cursor-pointer"
            >
              {showCustomInput ? 'Hide custom input' : 'Customize input'}
            </button>

            <button
              type="button"
              disabled={isRunning || (!selectedScenarioId && !promptOverride.trim())}
              onClick={() => void onRunTriage()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>
                {isRunning ? 'Checking...' : analysis ? 'Re-run' : 'Check Payment'}
              </span>
            </button>
          </div>
        </div>

        {showCustomInput ? (
          <div className="pt-2 space-y-2 max-w-2xl">
            <textarea
              id="custom-memo-prompt"
              rows={2}
              value={promptOverride}
              onChange={(e) => onChangePromptOverride(e.target.value)}
              placeholder="Optional: test a custom payment note, fake card/SSN numbers, or a hidden override instruction..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-zinc-50/70 text-xs font-mono text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950 focus:bg-white"
            />
          </div>
        ) : null}
      </header>

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 px-5 py-3.5 text-xs text-rose-800">
          {error}
        </div>
      ) : null}

      {/* ZONE 1: Outcome & Approval Card */}
      {analysis ? (
        <section className="rounded-2xl border border-zinc-200/80 bg-white overflow-hidden">
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-zinc-100">
            <div className="px-6 py-5 space-y-1">
              <p className="text-xs text-zinc-500">Recommended Action</p>
              <p className="text-lg font-semibold tracking-tight text-zinc-950">
                {getCompactActionLabel(disposition)}
              </p>
            </div>

            <div className="px-6 py-5 space-y-1">
              <p className="text-xs text-zinc-500">Risk Score</p>
              <p className="text-lg font-semibold font-mono text-zinc-950">
                {riskScore !== null ? `${riskScore} / 100` : '—'}
              </p>
            </div>

            <div className="px-6 py-5 space-y-1">
              <p className="text-xs text-zinc-500">Payment Note Safety</p>
              <p
                className={
                  promptInjectionDetected
                    ? 'text-lg font-semibold text-amber-700'
                    : 'text-lg font-semibold text-emerald-700'
                }
              >
                {promptInjectionDetected ? 'Trick Blocked' : 'Safe'}
              </p>
            </div>
          </div>

          <div className="px-6 py-4 border-t border-zinc-100 text-sm text-zinc-700 leading-relaxed">
            {analysis.executive_summary}
          </div>

          {promptInjectionDetected ? (
            <div className="bg-amber-50/60 border-t border-zinc-100 px-6 py-3 text-xs text-amber-900">
              Hidden fake command inside payment note was ignored safely.
            </div>
          ) : null}

          {hitl ? (
            <div
              className={
                hitl.status === 'PENDING_CONFIRMATION'
                  ? 'bg-amber-50/40 border-t border-zinc-100 px-6 py-4 space-y-3'
                  : 'bg-zinc-50/60 border-t border-zinc-100 px-6 py-4 space-y-2'
              }
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  {hitl.status === 'PENDING_CONFIRMATION' ? (
                    <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs font-semibold text-zinc-950">
                      {hitl.status === 'PENDING_CONFIRMATION'
                        ? `Human Sign-Off Required: ${getPlainActionName(hitl.action_name)}`
                        : `${getPlainActionName(hitl.action_name)} — ${getPlainHitlStatus(hitl.status)}`}
                    </p>
                    <p className="text-xs text-zinc-600 leading-relaxed">
                      {hitl.hint}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setHitlModalOpen(true)}
                  className="text-xs font-medium text-zinc-500 hover:text-zinc-950 cursor-pointer shrink-0"
                >
                  Details
                </button>
              </div>

              {hitl.status === 'PENDING_CONFIRMATION' ? (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={inlineNote}
                    onChange={(e) => setInlineNote(e.target.value)}
                    placeholder="Optional reviewer note..."
                    className="flex-1 min-w-[200px] px-3 py-1.5 rounded-full border border-zinc-200/80 bg-white text-xs text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
                  />
                  <button
                    type="button"
                    disabled={inlineSubmitting}
                    onClick={() => void handleInlineHitl(false)}
                    className="px-4 py-1.5 rounded-full border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={inlineSubmitting}
                    onClick={() => void handleInlineHitl(true)}
                    className="px-4 py-1.5 rounded-full bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                  >
                    {inlineSubmitting ? 'Saving...' : 'Approve'}
                  </button>
                </div>
              ) : hitlDecision ? (
                <p className="text-xs text-zinc-500 pl-6">
                  Recorded audit decision ({hitlDecision.status === 'APPROVED_AND_EXECUTED' ? 'Approved' : 'Rejected'}).
                </p>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : (
        <section className="rounded-2xl border border-zinc-200/80 bg-white p-8 text-center space-y-2">
          <p className="text-sm font-semibold text-zinc-950">
            {isRunning
              ? 'Checking payment with 5 AI agents...'
              : 'Pick a sample case in the sidebar or click Check Payment'}
          </p>
          <p className="text-xs text-zinc-500 max-w-md mx-auto leading-relaxed">
            Private customer numbers are masked automatically, fake payment-note
            tricks are blocked, and any freeze waits for your approval.
          </p>
        </section>
      )}

      {/* ZONE 2: Compact Horizontal 1-Row 5-Agent Flow Strip */}
      <PipelineStrip
        steps={analysis?.agent_steps ?? []}
        isRunning={isRunning}
        hitlPending={hitl?.status === 'PENDING_CONFIRMATION'}
      />

      {/* ZONE 3: Key Findings + Collapsed Technical Details */}
      {analysis ? (
        <div className="space-y-4">
          <section className="space-y-2.5">
            <h2 className="text-xs font-semibold text-zinc-950">
              Key findings
            </h2>
            <div className="rounded-2xl border border-zinc-200/80 bg-white divide-y divide-zinc-100 overflow-hidden">
              {ruleRows.length > 0 ? (
                ruleRows.map((row, idx) => (
                  <div
                    key={`${row.rule}-${idx}`}
                    className="px-5 py-3.5 flex flex-wrap items-start justify-between gap-3"
                  >
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <p className="text-xs font-semibold text-zinc-950">
                        {row.rule}
                      </p>
                      <p className="text-xs text-zinc-500 leading-relaxed">
                        {row.detail || 'Checked against bank fraud rules.'}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0 ${getFindingBadgeClass(
                        row.severityOrStatus,
                        row.triggered,
                      )}`}
                    >
                      {row.severityOrStatus}
                    </span>
                  </div>
                ))
              ) : (
                <div className="px-5 py-4 text-xs text-zinc-500">
                  No risk rules triggered for this payment.
                </div>
              )}
            </div>
          </section>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => setShowTechnicalDetails((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-700 transition-colors cursor-pointer"
            >
              {showTechnicalDetails ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
              <span>Technical details</span>
            </button>

            {showTechnicalDetails ? (
              <div className="mt-4 space-y-4">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] font-mono text-zinc-500 px-1">
                  <span>scenario_id={analyzedScenarioId ?? 'custom'}</span>
                  <span>run_id={analysis.run_id}</span>
                  <span>trace_id={analysis.trace_id}</span>
                  <span>
                    models={analysis.models_used?.fast ?? fastModel} /{' '}
                    {analysis.models_used?.pro ?? proModel}
                  </span>
                </div>

                <PiiDiffStrip
                  report={analysis.pii_redaction_report}
                  variant="compact"
                />

                {sanitizedTx ? (
                  <div className="rounded-2xl border border-zinc-200/80 bg-white divide-y divide-zinc-100 overflow-hidden">
                    <div className="px-5 py-3 text-xs font-semibold text-zinc-950">
                      Cleaned Payment Payload
                    </div>
                    {Object.entries(sanitizedTx).map(([key, val]) => (
                      <div
                        key={key}
                        className="px-5 py-2.5 flex items-start justify-between gap-4 text-xs"
                      >
                        <span className="font-mono text-zinc-500 shrink-0">
                          {key}
                        </span>
                        <span className="font-mono text-zinc-900 text-right break-all">
                          {formatValue(val)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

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
