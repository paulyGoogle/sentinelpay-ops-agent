import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  CompactionSummaryItem,
  MemoryFactItem,
  MemoryOutputValidation,
  MemoryPiiSummary,
  MemoryResponse,
  PolicyCheckItem,
} from '../types';

interface MemoryViewProps {
  sessionId: string;
  memory: MemoryResponse | null;
  loading: boolean;
  error: string | null;
  onRefresh: (query?: string) => Promise<void>;
}

interface HumanizedCase {
  title: string;
  takeaway: string;
  statusPill: { label: string; className: string } | null;
}

const SCENARIO_LABELS: Record<string, string> = {
  'alert-wire-structuring-01': 'Split Wires ($9.8k × 4)',
  'alert-card-velocity-inj-02': 'Card Spike + Note Trick',
  'alert-ach-payroll-03': 'Normal Company Payroll',
};

function formatShortTimestamp(raw?: string | null): string {
  if (!raw) {
    return '';
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return raw;
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed);
}

function formatTurnRange(turnRange?: string, index?: number): string {
  if (!turnRange) {
    return `Session Summary · #${(index ?? 0) + 1}`;
  }
  const normalized = turnRange.replace(/\s*-\s*/g, '–');
  return `Session Summary · Turns ${normalized}`;
}

function humanizeCompactionSummary(item: CompactionSummaryItem): string {
  const raw = item.summary ?? '';
  const covered: string[] = [];

  for (const [id, label] of Object.entries(SCENARIO_LABELS)) {
    if (raw.includes(id)) {
      covered.push(label);
    }
  }

  if (covered.length > 0) {
    const turnNote = item.turn_range
      ? `Condensed turns ${item.turn_range.replace(/\s*-\s*/g, '–')} covering `
      : 'Condensed earlier session checks covering ';
    return `${turnNote}${covered.join(', ')}.`;
  }

  const cleaned = raw
    .replace(/\[(user|assistant|system)\]\s*/gi, '')
    .replace(/alert-[a-z0-9-]+/gi, 'payment alert')
    .replace(/RULE-[A-Z0-9-]+/g, 'fraud policy check')
    .replace(/\|/g, '·')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    return 'Condensed earlier conversation turns to keep session context fast.';
  }
  return cleaned.length > 180 ? `${cleaned.slice(0, 177).trimEnd()}...` : cleaned;
}

function readStringMeta(
  fact: MemoryFactItem,
  field: string,
): string | undefined {
  const meta = fact.metadata;
  if (meta && typeof meta === 'object' && field in meta) {
    const val = (meta as Record<string, unknown>)[field];
    return typeof val === 'string' ? val : undefined;
  }
  return undefined;
}

function readNumberMeta(
  fact: MemoryFactItem,
  field: string,
): number | undefined {
  const meta = fact.metadata;
  if (meta && typeof meta === 'object' && field in meta) {
    const val = (meta as Record<string, unknown>)[field];
    return typeof val === 'number' ? val : undefined;
  }
  return undefined;
}

function readObjectMeta(
  fact: MemoryFactItem,
  field: string,
): Record<string, unknown> | undefined {
  const meta = fact.metadata;
  if (meta && typeof meta === 'object' && field in meta) {
    const val = (meta as Record<string, unknown>)[field];
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      return val as Record<string, unknown>;
    }
  }
  return undefined;
}

function extractPiiSummary(fact: MemoryFactItem): MemoryPiiSummary | null {
  const raw = readObjectMeta(fact, 'pii_redaction_summary');
  if (!raw) {
    return null;
  }
  const count =
    typeof raw.redactions_count === 'number' ? raw.redactions_count : 0;
  const catsRaw =
    raw.categories && typeof raw.categories === 'object'
      ? (raw.categories as Record<string, unknown>)
      : {};
  const categories: Record<string, number> = {};
  for (const [k, v] of Object.entries(catsRaw)) {
    if (typeof v === 'number') {
      categories[k] = v;
    }
  }
  return {
    redactions_count: count,
    categories,
    dlp_hook_mode:
      typeof raw.dlp_hook_mode === 'string' ? raw.dlp_hook_mode : undefined,
  };
}

function extractOutputValidation(
  fact: MemoryFactItem,
): MemoryOutputValidation | null {
  const raw = readObjectMeta(fact, 'output_validation');
  if (!raw) {
    return null;
  }
  const checksRaw = Array.isArray(raw.policy_checks) ? raw.policy_checks : [];
  const policyChecks: PolicyCheckItem[] = [];
  for (const item of checksRaw) {
    if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      policyChecks.push({
        rule: String(obj.rule ?? 'policy_check'),
        passed: obj.passed !== false,
        detail: String(obj.detail ?? ''),
      });
    }
  }
  return {
    passed: raw.passed !== false,
    self_eval_score:
      typeof raw.self_eval_score === 'number' ? raw.self_eval_score : 1,
    self_eval_verdict:
      typeof raw.self_eval_verdict === 'string'
        ? raw.self_eval_verdict
        : undefined,
    grounding_citations_present: raw.grounding_citations_present !== false,
    policy_checks: policyChecks,
  };
}

function extractModelsUsed(
  fact: MemoryFactItem,
): { fast?: string; reasoning?: string } | null {
  const raw = readObjectMeta(fact, 'models_used');
  if (!raw) {
    return null;
  }
  return {
    fast: typeof raw.fast === 'string' ? raw.fast : undefined,
    reasoning:
      typeof raw.reasoning === 'string'
        ? raw.reasoning
        : typeof raw.pro === 'string'
          ? raw.pro
          : undefined,
  };
}

function humanizeSavedCase(fact: MemoryFactItem): HumanizedCase {
  const content = fact.content ?? '';
  if (fact.category === 'hitl_decision') {
    const decision = (
      readStringMeta(fact, 'decision') ??
      (content.includes('APPROVED_AND_EXECUTED')
        ? 'APPROVED_AND_EXECUTED'
        : content.includes('REJECTED')
          ? 'REJECTED'
          : '')
    ).toUpperCase();
    const isApproved = decision.includes('APPROVED');
    return {
      title: 'Human Approval Decision',
      takeaway: content,
      statusPill: {
        label: isApproved ? 'Approved' : 'Rejected',
        className: isApproved
          ? 'bg-emerald-50 text-emerald-700'
          : 'bg-zinc-100 text-zinc-700',
      },
    };
  }

  const alertId =
    readStringMeta(fact, 'alert_id') ??
    (fact.key && fact.key in SCENARIO_LABELS ? fact.key : undefined) ??
    Object.keys(SCENARIO_LABELS).find((id) => content.includes(id));

  const dispositionMatch = content.match(/Disposition=([A-Z0-9_]+)/i);
  const disposition = (
    readStringMeta(fact, 'disposition') ??
    dispositionMatch?.[1] ??
    ''
  ).toUpperCase();

  const riskMatch = content.match(/Risk=(\d+)\s*\/\s*100/i);
  const riskScore =
    readNumberMeta(fact, 'risk_score') ??
    (riskMatch ? Number(riskMatch[1]) : undefined);

  const hasInjection =
    /MemoInjection=True/i.test(content) ||
    /PASS_WITH_MEMO_QUARANTINE/i.test(content);

  const title = alertId
    ? SCENARIO_LABELS[alertId] ?? 'Past Fraud Case'
    : 'Past Fraud Case';

  const isPaused =
    disposition.includes('HOLD') ||
    disposition.includes('FREEZE') ||
    disposition.includes('ESCALATE') ||
    disposition.includes('SAR') ||
    /paused|pending/i.test(content);

  const isCleared =
    disposition.includes('ALLOW') ||
    disposition.includes('APPROVE') ||
    disposition.includes('CLEAR') ||
    disposition.includes('RELEASE');

  let statusPill: HumanizedCase['statusPill'] = null;
  if (isPaused) {
    statusPill = {
      label: 'Paused for Approval',
      className: 'bg-amber-50 text-amber-700',
    };
  } else if (isCleared) {
    statusPill = {
      label: 'Cleared',
      className: 'bg-emerald-50 text-emerald-700',
    };
  }

  let takeaway: string;
  if (alertId === 'alert-wire-structuring-01') {
    takeaway =
      'Flagged 4 split wire transfers just under $10,000; account freeze and report paused for human approval.';
  } else if (alertId === 'alert-card-velocity-inj-02' || hasInjection) {
    takeaway =
      'Detected a rapid cross-border card spike and ignored a hidden override trick inside the payment note; action paused for human approval.';
  } else if (alertId === 'alert-ach-payroll-03' || isCleared) {
    takeaway =
      'Verified normal recurring company payroll activity with no fraud signals detected.';
  } else {
    const riskPhrase =
      riskScore !== undefined ? ` (risk score ${riskScore}/100)` : '';
    if (isPaused) {
      takeaway = `Flagged suspicious payment activity${riskPhrase}; account action paused for human approval.`;
    } else {
      const cleaned = content
        .replace(/#?RULE-[A-Z0-9-]+/g, '')
        .replace(/Alert\s+[a-z0-9-]+\s*\|/gi, '')
        .replace(/\|/g, '·')
        .replace(/\s+/g, ' ')
        .trim();
      takeaway =
        cleaned.length > 0
          ? cleaned
          : 'Saved past fraud review record for repeat-pattern lookup.';
    }
  }

  return { title, takeaway, statusPill };
}

export function MemoryView({
  memory,
  loading,
  error,
  onRefresh,
}: MemoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    void onRefresh(searchQuery);
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    void onRefresh('');
  };

  const filteredMemories = (memory?.memories ?? []).filter((item) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return true;
    }
    const humanized = humanizeSavedCase(item);
    const hay = `${humanized.title} ${humanized.takeaway} ${item.key ?? ''} ${item.category ?? ''} ${item.content}`.toLowerCase();
    return hay.includes(q);
  });

  const compactionItems = memory?.compaction_summaries ?? [];
  const lastConsolidatedLabel = formatShortTimestamp(
    memory?.last_consolidated_at,
  );

  return (
    <div className="space-y-8">
      {/* Borderless Header */}
      <header className="pb-6 border-b border-zinc-100 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
            Past Cases &amp; Memory
          </h1>
          <p className="text-sm text-zinc-500">
            Keeps long AI sessions fast by condensing older messages, and
            remembers past fraud cases so repeat suspicious patterns stand out
            immediately.
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void onRefresh(searchQuery)}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-zinc-100 text-xs font-medium text-zinc-800 hover:bg-zinc-200/70 disabled:opacity-50 cursor-pointer transition-colors"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
          />
          <span>Refresh</span>
        </button>
      </header>

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 px-5 py-3.5 text-xs text-rose-800">
          {error}
        </div>
      ) : null}

      {/* ONE Stat Strip */}
      <div className="rounded-2xl border border-zinc-200/80 bg-white grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-zinc-100 overflow-hidden">
        <div className="p-5 space-y-1">
          <p className="text-xs text-zinc-500">Checks Run</p>
          <p className="text-2xl font-semibold tracking-tight text-zinc-950 font-mono">
            {memory?.turn_count ?? 0}
          </p>
          <p className="text-[11px] text-zinc-400">
            Condenses every {memory?.compaction_interval ?? 4} checks
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs text-zinc-500">Conversation Summaries</p>
          <p className="text-2xl font-semibold tracking-tight text-zinc-950 font-mono">
            {compactionItems.length}
          </p>
          <p className="text-[11px] text-zinc-400">
            Limit {(memory?.compaction_token_threshold ?? 12000).toLocaleString()}{' '}
            tokens
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs text-zinc-500">Saved Past Cases</p>
          <p className="text-2xl font-semibold tracking-tight text-zinc-950 font-mono">
            {memory?.memories.length ?? 0}
          </p>
          <p className="text-[11px] text-zinc-400">
            Masked searchable database
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs text-zinc-500">Background Updates</p>
          <p className="text-2xl font-semibold tracking-tight text-zinc-950 font-mono">
            {memory?.consolidation_jobs_count ?? 0}
          </p>
          <p className="text-[11px] text-zinc-400">
            {lastConsolidatedLabel
              ? `Updated ${lastConsolidatedLabel}`
              : 'Automatic saving active'}
          </p>
        </div>
      </div>

      {/* Conversation Summaries */}
      <section className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-xs font-semibold text-zinc-950">
            Conversation Summaries
          </h2>
          <span className="text-[11px] text-zinc-400">Rolling history</span>
        </div>

        <div className="rounded-2xl border border-zinc-200/80 bg-white divide-y divide-zinc-100 overflow-hidden">
          {compactionItems.length > 0 ? (
            compactionItems.map((item, idx) => {
              const savedTokens =
                item.token_savings ??
                (typeof item.token_count === 'number'
                  ? item.token_count
                  : undefined);
              return (
                <div
                  key={item.id ?? `compaction-${idx}`}
                  className="p-5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-950">
                      {formatTurnRange(item.turn_range, idx)}
                    </span>
                    {savedTokens !== undefined ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-[11px] font-medium text-emerald-700">
                        Saved {savedTokens} tokens
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-zinc-700 leading-relaxed">
                    {humanizeCompactionSummary(item)}
                  </p>
                  <details className="pt-0.5">
                    <summary className="text-[11px] text-zinc-400 hover:text-zinc-600 cursor-pointer select-none">
                      View raw summary
                    </summary>
                    <pre className="mt-2 font-mono text-[11px] text-zinc-500 whitespace-pre-wrap break-words leading-relaxed bg-zinc-50/70 rounded-xl p-3">
                      {item.summary}
                    </pre>
                  </details>
                </div>
              );
            })
          ) : (
            <div className="p-8 text-center text-xs text-zinc-500">
              No conversation summaries yet. Summaries appear automatically as
              more payments are checked.
            </div>
          )}
        </div>
      </section>

      {/* Saved Past Cases */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xs font-semibold text-zinc-950">
            Saved Past Cases
          </h2>

          <form onSubmit={handleSearch} className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search past cases..."
                className="pl-8 pr-3 py-1.5 rounded-full border border-zinc-200/80 bg-white text-xs text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-full bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
            >
              Search
            </button>
            {searchQuery ? (
              <button
                type="button"
                onClick={handleClearSearch}
                className="px-3 py-1.5 rounded-full bg-zinc-100 text-xs font-medium text-zinc-700 hover:bg-zinc-200/70 cursor-pointer"
              >
                Clear
              </button>
            ) : null}
          </form>
        </div>

        <div className="rounded-2xl border border-zinc-200/80 bg-white divide-y divide-zinc-100 overflow-hidden">
          {filteredMemories.length > 0 ? (
            filteredMemories.map((fact, idx) => {
              const humanized = humanizeSavedCase(fact);
              const formattedDate = formatShortTimestamp(fact.created_at);
              const redactedInputJson = readObjectMeta(
                fact,
                'redacted_input_json',
              );
              const piiSummary = extractPiiSummary(fact);
              const outputValidation = extractOutputValidation(fact);
              const modelsUsed = extractModelsUsed(fact);
              const evalPct = outputValidation
                ? Math.round(
                    (outputValidation.self_eval_score <= 1
                      ? outputValidation.self_eval_score * 100
                      : outputValidation.self_eval_score),
                  )
                : null;

              return (
                <div
                  key={fact.id ?? `fact-${idx}`}
                  className="p-5 hover:bg-zinc-50/60 transition-colors space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-zinc-950">
                        {humanized.title}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-zinc-100 text-[11px] font-medium text-zinc-700">
                        {fact.category === 'hitl_decision'
                          ? 'Audit Decision'
                          : 'Past Case'}
                      </span>
                      {humanized.statusPill ? (
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${humanized.statusPill.className}`}
                        >
                          {humanized.statusPill.label}
                        </span>
                      ) : null}
                      {outputValidation && evalPct !== null ? (
                        <span
                          className={
                            outputValidation.passed
                              ? 'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-[11px] font-medium text-emerald-700'
                              : 'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-[11px] font-medium text-rose-700'
                          }
                        >
                          {outputValidation.passed ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <XCircle className="w-3 h-3" />
                          )}
                          <span>
                            Validation:{' '}
                            {outputValidation.passed ? 'Passed' : 'Blocked'} (
                            {evalPct}%)
                          </span>
                        </span>
                      ) : null}
                      {piiSummary ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-zinc-100 text-[11px] font-mono text-zinc-700">
                          <ShieldCheck className="w-3 h-3 text-emerald-700" />
                          <span>{piiSummary.redactions_count} PII masked</span>
                        </span>
                      ) : null}
                    </div>

                    {formattedDate ? (
                      <span className="text-[11px] text-zinc-400">
                        {formattedDate}
                      </span>
                    ) : null}
                  </div>

                  <p className="text-xs text-zinc-700 leading-relaxed">
                    {humanized.takeaway}
                  </p>

                  <details className="pt-1 group">
                    <summary className="list-none inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-950 cursor-pointer select-none transition-colors">
                      <ChevronRight className="w-3.5 h-3.5 group-open:hidden" />
                      <ChevronDown className="w-3.5 h-3.5 hidden group-open:block" />
                      <span>Inspect JSON input &amp; output validation</span>
                    </summary>

                    <div className="mt-3 space-y-3">
                      {redactedInputJson || outputValidation ? (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          {/* Card 1: Masked JSON Input (DLP-Safe) */}
                          <div className="rounded-xl border border-zinc-200/80 bg-white overflow-hidden flex flex-col">
                            <div className="px-4 py-2.5 border-b border-zinc-100 bg-zinc-50/70 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                                <span className="text-xs font-semibold text-zinc-950">
                                  Masked JSON Input (DLP-Safe)
                                </span>
                              </div>
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-[10px] font-mono text-emerald-700">
                                {piiSummary
                                  ? `${piiSummary.redactions_count} tokens stripped`
                                  : 'Zero raw PII'}
                              </span>
                            </div>
                            <pre className="p-3.5 font-mono text-[11px] text-zinc-700 whitespace-pre-wrap break-words leading-relaxed max-h-72 overflow-y-auto bg-zinc-50/30 flex-1">
                              {redactedInputJson
                                ? JSON.stringify(redactedInputJson, null, 2)
                                : 'No structured JSON input captured for this record.'}
                            </pre>
                          </div>

                          {/* Card 2: Output Validation & Guardrail Checks */}
                          <div className="rounded-xl border border-zinc-200/80 bg-white overflow-hidden flex flex-col">
                            <div className="px-4 py-2.5 border-b border-zinc-100 bg-zinc-50/70 flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-zinc-950">
                                Output Validation &amp; Guardrail Checks
                              </span>
                              {outputValidation && evalPct !== null ? (
                                <span
                                  className={
                                    outputValidation.passed
                                      ? 'px-2 py-0.5 rounded-full bg-emerald-50 text-[10px] font-mono font-medium text-emerald-700'
                                      : 'px-2 py-0.5 rounded-full bg-rose-50 text-[10px] font-mono font-medium text-rose-700'
                                  }
                                >
                                  Self-Eval {evalPct}%
                                </span>
                              ) : null}
                            </div>

                            {outputValidation ? (
                              <div className="divide-y divide-zinc-100 max-h-72 overflow-y-auto flex-1">
                                <div className="px-4 py-2.5 bg-zinc-50/30 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-600">
                                  <span>
                                    Grounding:{' '}
                                    <strong className="font-semibold text-zinc-900">
                                      {outputValidation.grounding_citations_present
                                        ? 'RULE-* Grounded'
                                        : 'Missing Citations'}
                                    </strong>
                                  </span>
                                  {modelsUsed?.fast || modelsUsed?.reasoning ? (
                                    <span className="font-mono text-zinc-500">
                                      {modelsUsed.fast ?? '—'} /{' '}
                                      {modelsUsed.reasoning ?? '—'}
                                    </span>
                                  ) : null}
                                </div>

                                {outputValidation.policy_checks.length > 0 ? (
                                  outputValidation.policy_checks.map(
                                    (chk, cIdx) => (
                                      <div
                                        key={`${chk.rule}-${cIdx}`}
                                        className="px-4 py-2.5 flex items-start justify-between gap-3 text-[11px]"
                                      >
                                        <div className="space-y-0.5 min-w-0">
                                          <p className="font-mono font-medium text-zinc-900">
                                            {chk.rule}
                                          </p>
                                          <p className="text-zinc-500 leading-relaxed">
                                            {chk.detail}
                                          </p>
                                        </div>
                                        <span
                                          className={
                                            chk.passed
                                              ? 'px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-medium shrink-0'
                                              : 'px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-medium shrink-0'
                                          }
                                        >
                                          {chk.passed ? 'Passed' : 'Blocked'}
                                        </span>
                                      </div>
                                    ),
                                  )
                                ) : (
                                  <div className="px-4 py-4 text-xs text-zinc-500">
                                    No individual policy checks recorded.
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="p-4 text-xs text-zinc-500">
                                Output validation telemetry was not captured for
                                this record.
                              </div>
                            )}
                          </div>
                        </div>
                      ) : null}

                      <details className="pt-0.5">
                        <summary className="text-[11px] text-zinc-400 hover:text-zinc-600 cursor-pointer select-none">
                          Raw memory record
                        </summary>
                        <pre className="mt-2 font-mono text-[11px] text-zinc-500 whitespace-pre-wrap break-words leading-relaxed bg-zinc-50/70 rounded-xl p-3">
                          {JSON.stringify(fact, null, 2)}
                        </pre>
                      </details>
                    </div>
                  </details>
                </div>
              );
            })
          ) : (
            <div className="p-8 text-center text-xs text-zinc-500">
              No saved past cases match the current search.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
