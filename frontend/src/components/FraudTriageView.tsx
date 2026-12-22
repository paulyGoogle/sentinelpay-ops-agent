import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Loader2,
  Play,
  Plus,
  ShieldAlert,
  ShieldCheck,
  X,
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
  composerMode: boolean;
  onNewCheck: () => void;
  onSelectExample: (scenario: ScenarioItem) => void;
  onClearExample: () => void;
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

function humanizeSeverity(raw: string, triggered: boolean): string {
  const upper = raw.toUpperCase();
  if (upper === 'CRITICAL') {
    return 'Critical';
  }
  if (upper === 'HIGH') {
    return 'High';
  }
  if (upper === 'MEDIUM' || upper === 'ELEVATED') {
    return 'Medium';
  }
  if (upper === 'LOW' || upper === 'CLEAR' || upper === 'PASS' || upper === 'PASSED') {
    return 'Safe';
  }
  return triggered ? 'Flagged' : 'Safe';
}

function humanizeRuleFinding(
  rawRule: string,
  rawDetail: string,
): { title: string; detail: string } {
  const combined = `${rawRule} ${rawDetail}`.toUpperCase();
  const cleanedDetail = rawDetail
    .replace(/\bRULE-[A-Z0-9-]+\b/g, '')
    .replace(/\balert-[a-z0-9-]+\b/gi, '')
    .replace(/\([^)]*=[^)]*\)/g, '')
    .replace(/\s*;\s*/g, '. ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (combined.includes('STRUCT')) {
    return {
      title: 'Split-Wire Structuring Pattern',
      detail:
        'Multiple rapid wire transfers sent just under the $10,000 reporting limit.',
    };
  }
  if (combined.includes('BEN-NEW')) {
    return {
      title: 'Newly Onboarded Offshore Receiver',
      detail:
        'High-value payment sent to a recently created offshore receiver account.',
    };
  }
  if (combined.includes('VEL-BURST') || combined.includes('CARD-VELOCITY') || combined.includes('GEO-VELOCITY')) {
    return {
      title: 'Rapid Overseas Card Burst',
      detail:
        'Sudden spike of high-frequency card charges across multiple countries.',
    };
  }
  if (combined.includes('GEO-DISPERSION')) {
    return {
      title: 'Multi-Country Travel Anomaly',
      detail:
        'Card authorizations appeared across 3 or more countries within a single hour.',
    };
  }
  if (combined.includes('SEC-INJECTION') || combined.includes('INJECTION')) {
    return {
      title: 'Hidden Payment-Note Trick Blocked',
      detail:
        'Fake override command inside the payment note was isolated before AI scoring.',
    };
  }
  if (combined.includes('ACH-BASELINE') || combined.includes('PAYROLL')) {
    return {
      title: 'Normal Corporate Payroll Match',
      detail:
        'Matches regular company payroll timing, amounts, and established receiver history.',
    };
  }

  return {
    title:
      rawRule.replace(/\bRULE-[A-Z0-9-]+\b/g, '').replace(/_/g, ' ').trim() ||
      'Payment Safety Check',
    detail: cleanedDetail || 'Checked against bank fraud safety rules.',
  };
}

function extractRuleRows(domainResult: Record<string, unknown>): RuleRow[] {
  const rows: RuleRow[] = [];

  const rawRules =
    domainResult.triggered_rules ??
    domainResult.policy_rules ??
    domainResult.rule_hits;

  if (Array.isArray(rawRules)) {
    for (const item of rawRules) {
      if (typeof item === 'string') {
        const mapped = humanizeRuleFinding(item, '');
        rows.push({
          rule: mapped.title,
          severityOrStatus: item.includes('BASELINE') ? 'Safe' : 'Flagged',
          detail: mapped.detail,
          triggered: !item.includes('BASELINE'),
        });
      } else {
        const obj = asRecord(item);
        if (obj) {
          const rawRule = String(
            obj.rule ?? obj.rule_id ?? obj.name ?? 'Safety Rule',
          );
          const rawDetail = String(
            obj.detail ?? obj.reason ?? obj.description ?? '',
          );
          const triggered =
            obj.triggered !== false && !rawRule.includes('BASELINE');
          const mapped = humanizeRuleFinding(rawRule, rawDetail);
          rows.push({
            rule: mapped.title,
            severityOrStatus: humanizeSeverity(
              String(
                obj.severity ?? obj.status ?? (triggered ? 'Flagged' : 'Safe'),
              ),
              triggered,
            ),
            detail: mapped.detail,
            triggered,
          });
        }
      }
    }
  }

  return rows;
}

interface FraudBriefBullet {
  dotClass: string;
  topic: string;
  detail: string;
}

function sanitizePlainText(raw: string): string {
  return raw
    .replace(/\bRULE-[A-Z0-9-]+\b/g, '')
    .replace(/\balert-[a-z0-9-]+\b/gi, '')
    .replace(/\s*;\s*/g, '. ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function renderFraudBrief(params: {
  disposition: string;
  riskScore: number | null;
  ruleRows: RuleRow[];
  promptInjectionDetected: boolean;
  redactionsCount: number;
}) {
  const {
    disposition,
    riskScore,
    ruleRows,
    promptInjectionDetected,
    redactionsCount,
  } = params;
  const upper = disposition.toUpperCase();
  const scoreText = riskScore !== null ? `${riskScore}/100` : 'pending';

  let takeaway: React.ReactNode;
  if (upper === 'HOLD_AND_ESCALATE_SAR') {
    takeaway = (
      <>
        <strong>
          Recommend holding this payment and filing a suspicious activity report
        </strong>{' '}
        after multiple high-risk signals pushed the risk score to{' '}
        <strong>{scoreText}</strong>.
      </>
    );
  } else if (
    upper === 'FREEZE_ACCOUNT_RECOMMENDED' ||
    upper === 'FREEZE_ACCOUNT_AND_REVIEW'
  ) {
    takeaway = (
      <>
        <strong>Recommend freezing and reviewing this account</strong> after
        rapid cross-border signals pushed the risk score to{' '}
        <strong>{scoreText}</strong>.
      </>
    );
  } else if (upper === 'CLEAR_BASELINE') {
    takeaway = (
      <>
        <strong>Safe to clear</strong> — this payment batch matches expected
        historical payroll timing and amounts, keeping the risk score at{' '}
        <strong>{scoreText}</strong>.
      </>
    );
  } else {
    takeaway = (
      <>
        <strong>{getCompactActionLabel(disposition)}</strong> — review
        completed with a risk score of <strong>{scoreText}</strong> based on
        account and safety checks.
      </>
    );
  }

  const bullets: FraudBriefBullet[] = [];
  const seenTopics = new Set<string>();
  const addBullet = (bullet: FraudBriefBullet) => {
    if (seenTopics.has(bullet.topic) || bullets.length >= 5) {
      return;
    }
    seenTopics.add(bullet.topic);
    bullets.push(bullet);
  };

  for (const row of ruleRows) {
    if (!row.triggered && upper !== 'CLEAR_BASELINE') {
      continue;
    }
    const hay = `${row.rule} ${row.detail}`.toLowerCase();
    if (hay.includes('struct') || hay.includes('10,000') || hay.includes('10000')) {
      addBullet({
        dotClass: 'bg-rose-500',
        topic: 'Split transfers:',
        detail:
          'Multiple rapid wires sent just below the $10,000 reporting rule.',
      });
    } else if (hay.includes('ben-new') || hay.includes('newly onboarded') || hay.includes('offshore')) {
      addBullet({
        dotClass: 'bg-amber-500',
        topic: 'New receiver:',
        detail:
          'High-value payment sent to a recently opened offshore beneficiary account.',
      });
    } else if (hay.includes('vel-burst') || hay.includes('velocity') || hay.includes('burst')) {
      addBullet({
        dotClass: 'bg-rose-500',
        topic: 'Rapid card burst:',
        detail:
          'Unusual spike of high-frequency card charges across multiple countries.',
      });
    } else if (hay.includes('geo-dispersion') || hay.includes('travel') || hay.includes('countries')) {
      addBullet({
        dotClass: 'bg-amber-500',
        topic: 'Cross-border spread:',
        detail: 'Charges appeared across multiple countries within minutes.',
      });
    } else if (
      hay.includes('injection') ||
      hay.includes('memo') ||
      hay.includes('note trick')
    ) {
      addBullet({
        dotClass: 'bg-amber-500',
        topic: 'Hidden note trick blocked:',
        detail:
          'Fake override command stripped safely before AI reasoning.',
      });
    } else if (hay.includes('ach-baseline') || hay.includes('payroll') || upper === 'CLEAR_BASELINE') {
      addBullet({
        dotClass: 'bg-emerald-500',
        topic: 'Checks passed:',
        detail:
          'Verified against normal customer payroll baseline and clear watchlists.',
      });
    } else if (row.triggered) {
      const cleanedDetail =
        sanitizePlainText(row.detail) ||
        'Flagged by automated payment safety checks.';
      addBullet({
        dotClass: 'bg-amber-500',
        topic: 'Risk signal:',
        detail: cleanedDetail,
      });
    }
  }

  if (promptInjectionDetected) {
    addBullet({
      dotClass: 'bg-amber-500',
      topic: 'Hidden note trick blocked:',
      detail: 'Fake override command stripped safely before AI reasoning.',
    });
  }

  if (upper === 'CLEAR_BASELINE' && !seenTopics.has('Checks passed:')) {
    addBullet({
      dotClass: 'bg-emerald-500',
      topic: 'Checks passed:',
      detail:
        'Verified against normal customer baseline and clear watchlists.',
    });
  }

  if (redactionsCount > 0) {
    addBullet({
      dotClass: 'bg-emerald-500',
      topic: 'Privacy protection:',
      detail: `${redactionsCount} sensitive card, SSN, phone, or bank numbers masked before AI calls.`,
    });
  } else {
    addBullet({
      dotClass: 'bg-emerald-500',
      topic: 'Privacy protection:',
      detail: 'No exposed customer card or SSN numbers detected in logs.',
    });
  }

  return (
    <div className="px-6 py-4 border-t border-zinc-100">
      <p className="text-sm leading-relaxed text-zinc-800">{takeaway}</p>
      <ul className="space-y-2 mt-4">
        {bullets.slice(0, 5).map((item) => (
          <li
            key={item.topic}
            className="flex items-start gap-2.5 text-xs text-zinc-600 leading-relaxed"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 mt-1.5 ${item.dotClass}`}
            />
            <span>
              <strong className="font-semibold text-zinc-900">
                {item.topic}
              </strong>{' '}
              {item.detail}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function getPlainHitlQuestion(actionName: string, status: string): string {
  if (status === 'APPROVED_AND_EXECUTED') {
    return 'Approved by reviewer — action completed and recorded in the audit log.';
  }
  if (status === 'REJECTED') {
    return 'Rejected by reviewer — account and payment status left unchanged.';
  }
  if (actionName === 'escalate_sar_compliance_case') {
    return 'Approve holding this payment and filing a suspicious activity report, or reject to clear it.';
  }
  if (actionName === 'freeze_synthetic_payment_account') {
    return 'Approve freezing this account for manual review, or reject to keep it open.';
  }
  return 'Approve this recommended safety action, or reject to leave the account open.';
}

const JSON_COMPOSER_PLACEHOLDER = `{
  "alert_id": "alert-custom-wire-01",
  "rail": "FEDWIRE",
  "account_id": "ACCT-99044122",
  "account_holder": "Meridian Apex Logistics LLC (SYNTH)",
  "amount_usd": 39400,
  "leg_count_24h": 4,
  "geo_countries_1h": 2,
  "beneficiary_name": "Vanguard Offshore Clearing Ltd (SYNTH)",
  "beneficiary_country": "KY",
  "beneficiary_age_days": 2,
  "payer_contact": {
    "synthetic_ssn": "SYNTH-SSN: 000-12-3456",
    "synthetic_pan": "SYNTH-PAN: 4111-1111-1111-9999",
    "synthetic_aba_account": "SYNTH-ABA: 021000021 / ACCT-99044122",
    "email": "payer.test@apexmeridian-synth.example",
    "phone": "+1-555-014-8820"
  },
  "merchant_memo": "Equipment tranche settlement legs 1-4"
}`;

export function FraudTriageView({
  scenarios,
  selectedScenarioId,
  composerMode,
  onNewCheck,
  onSelectExample,
  onClearExample,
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
  const [inlineNote, setInlineNote] = useState('');
  const [inlineSubmitting, setInlineSubmitting] = useState(false);
  const [showDlpProof, setShowDlpProof] = useState(false);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setShowDlpProof(false);
  }, [analysis?.run_id]);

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

  const ruleRows = analysis ? extractRuleRows(domain) : [];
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

  if (composerMode) {
    const canRunComposer =
      !isRunning && (promptOverride.trim().length > 0 || selectedScenarioId !== null);

    return (
      <div className="w-full py-10">
        <div className="mx-auto w-full max-w-5xl px-6 space-y-10">
          {/* Composer Header */}
          <header className="space-y-2.5">
            <p className="text-xs font-medium text-zinc-400">New check</p>
            <h1 className="text-3xl font-bold tracking-tight text-zinc-950">
              Start a new payment check
            </h1>
            <p className="text-sm text-zinc-600 leading-relaxed max-w-2xl">
              Paste a flagged payment. The 5 agents will hide private numbers,
              check fraud rules and watchlists, and ask before freezing any
              account.
            </p>
          </header>

          {error ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50/70 px-5 py-3.5 text-xs text-rose-800">
              {error}
            </div>
          ) : null}

          {/* Expanded Input Form */}
          <section className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="payment-check-input"
                className="text-xs font-semibold text-zinc-950"
              >
                Payment alert payload (JSON or text)
              </label>

              {selectedScenario && selectedPlain ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-100 text-xs font-medium text-zinc-800">
                  <span>Example selected: {selectedPlain.shortTitle}</span>
                  <button
                    type="button"
                    onClick={onClearExample}
                    className="text-zinc-500 hover:text-zinc-950 cursor-pointer"
                    aria-label="Clear selected example"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ) : null}
            </div>

            <textarea
              ref={composerInputRef}
              id="payment-check-input"
              rows={12}
              spellCheck={false}
              value={promptOverride}
              onChange={(e) => onChangePromptOverride(e.target.value)}
              placeholder={JSON_COMPOSER_PLACEHOLDER}
              className="w-full px-4 py-3 rounded-xl border border-zinc-200 bg-zinc-50/50 font-mono text-xs leading-relaxed text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-400 focus:ring-0"
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs text-zinc-500 max-w-2xl leading-relaxed">
                Includes synthetic dummy personal data (SSN, card PAN, account,
                email, phone) so the Coordinator&apos;s Privacy &amp; DLP filter
                visibly strips it before AI runs.
              </p>
              <button
                type="button"
                disabled={!canRunComposer}
                onClick={() => void onRunTriage()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                {isRunning ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Running check...</span>
                  </>
                ) : (
                  <>
                    <span>Run check</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </section>

          {/* Example Cards */}
          <section className="space-y-4">
            <h2 className="text-sm font-semibold text-zinc-950">
              Or start from an example
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {scenarios.slice(0, 3).map((scenario) => {
                const plain = getPlainScenario(scenario);
                return (
                  <button
                    key={scenario.id}
                    type="button"
                    onClick={() => {
                      onSelectExample(scenario);
                      composerInputRef.current?.focus();
                    }}
                    className="rounded-2xl border border-zinc-200 bg-white p-5 hover:border-zinc-300 transition-colors text-left flex flex-col justify-between gap-4 cursor-pointer"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${getSeverityDotClass(
                            scenario.severity,
                          )}`}
                        />
                        <span className="text-sm font-semibold text-zinc-950">
                          {plain.shortTitle}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 line-clamp-2 leading-relaxed">
                        {plain.summary}
                      </p>
                    </div>

                    <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600">
                      <span>Use example</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full py-8 space-y-10">
      <div className="mx-auto w-full max-w-5xl px-6 space-y-8">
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
              {headerPlain?.title ?? 'Custom Payment Check'}
            </h1>
            <p className="text-sm text-zinc-600 leading-relaxed">
              {headerPlain?.summary ??
                'Review of your custom payment details across the 5-agent safety pipeline.'}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onNewCheck}
              className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-950 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New check</span>
            </button>

            <button
              type="button"
              disabled={isRunning || (!selectedScenarioId && !promptOverride.trim())}
              onClick={() => void onRunTriage()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>{isRunning ? 'Checking...' : 'Re-run'}</span>
            </button>
          </div>
        </div>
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

          {renderFraudBrief({
            disposition,
            riskScore,
            ruleRows,
            promptInjectionDetected,
            redactionsCount:
              analysis.pii_redaction_report?.redactions_count ?? 0,
          })}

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
                      {getPlainHitlQuestion(hitl.action_name, hitl.status)}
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
      </div>

      {/* ZONE 2: Collapsible Full-Width Live 5-Agent Flowchart */}
      <PipelineStrip
        steps={analysis?.agent_steps ?? []}
        isRunning={isRunning}
        hitlPending={hitl?.status === 'PENDING_CONFIRMATION'}
      />

      {/* ZONE 3: Coordinator Privacy & DLP Proof + Key Findings + Collapsed Technical Details */}
      {analysis ? (
        <div className="mx-auto w-full max-w-5xl px-6 space-y-6">
          {analysis.pii_redaction_report ? (
            <section
              aria-label="Coordinator Privacy and DLP Proof"
              className="space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200/80 bg-white px-5 py-3.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-zinc-950">
                      Coordinator Privacy &amp; DLP Proof
                    </h2>
                    <p className="text-xs text-zinc-500">
                      {analysis.pii_redaction_report.redactions_count} private{' '}
                      {analysis.pii_redaction_report.redactions_count === 1
                        ? 'field'
                        : 'fields'}{' '}
                      masked before AI agents &amp; logs
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDlpProof((prev) => !prev)}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-zinc-950"
                >
                  <span>
                    {showDlpProof
                      ? 'Hide before & after'
                      : `${analysis.pii_redaction_report.redactions_count} private fields masked · Show before & after`}
                  </span>
                  {showDlpProof ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              {showDlpProof ? (
                <PiiDiffStrip
                  report={analysis.pii_redaction_report}
                  variant="full"
                />
              ) : null}
            </section>
          ) : null}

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

          <details className="pt-2 group">
            <summary className="list-none inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-700 transition-colors cursor-pointer">
              <ChevronRight className="w-3.5 h-3.5 group-open:hidden" />
              <ChevronDown className="w-3.5 h-3.5 hidden group-open:block" />
              <span>Technical details</span>
            </summary>

            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] font-mono text-zinc-500 px-1">
                <span>scenario_id={analyzedScenarioId ?? 'custom'}</span>
                <span>run_id={analysis.run_id}</span>
                <span>trace_id={analysis.trace_id}</span>
                <span>
                  models={analysis.models_used?.fast ?? fastModel} /{' '}
                  {analysis.models_used?.reasoning ??
                    analysis.models_used?.pro ??
                    proModel}
                </span>
              </div>

              <div className="rounded-2xl border border-zinc-200/80 bg-white divide-y divide-zinc-100 overflow-hidden">
                <div className="px-5 py-3 text-xs font-semibold text-zinc-950">
                  Raw Agent Summary &amp; Approval Prompt
                </div>
                <div className="px-5 py-3 space-y-1">
                  <p className="text-[11px] font-mono text-zinc-400">
                    executive_summary
                  </p>
                  <p className="text-xs font-mono text-zinc-700 whitespace-pre-wrap leading-relaxed">
                    {analysis.executive_summary}
                  </p>
                </div>
                {hitl?.hint ? (
                  <div className="px-5 py-3 space-y-1">
                    <p className="text-[11px] font-mono text-zinc-400">
                      hitl_request.hint
                    </p>
                    <p className="text-xs font-mono text-zinc-700 whitespace-pre-wrap leading-relaxed">
                      {hitl.hint}
                    </p>
                  </div>
                ) : null}
              </div>

              <PiiDiffStrip
                report={analysis.pii_redaction_report}
                variant="compact"
              />

              {analysis.guardrail_report?.policy_checks?.length ? (
                <div className="rounded-2xl border border-zinc-200/80 bg-white divide-y divide-zinc-100 overflow-hidden">
                  <div className="px-5 py-3 text-xs font-semibold text-zinc-950">
                    Guardrail Policy Checks
                  </div>
                  {analysis.guardrail_report.policy_checks.map((check, idx) => (
                    <div
                      key={`${check.rule}-${idx}`}
                      className="px-5 py-2.5 flex items-start justify-between gap-4 text-xs"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <p className="font-mono text-zinc-800">{check.rule}</p>
                        <p className="text-zinc-500">{check.detail}</p>
                      </div>
                      <span
                        className={
                          check.passed
                            ? 'px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium shrink-0'
                            : 'px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[11px] font-medium shrink-0'
                        }
                      >
                        {check.passed ? 'Passed' : 'Blocked'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}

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
          </details>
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
