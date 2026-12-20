import { useState, type FormEvent } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import type {
  CompactionSummaryItem,
  MemoryFactItem,
  MemoryResponse,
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

function humanizeSavedCase(fact: MemoryFactItem): HumanizedCase {
  const content = fact.content ?? '';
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
              return (
                <div
                  key={fact.id ?? `fact-${idx}`}
                  className="p-5 hover:bg-zinc-50/60 transition-colors space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-zinc-950">
                        {humanized.title}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-zinc-100 text-[11px] font-medium text-zinc-700">
                        Past Case
                      </span>
                      {humanized.statusPill ? (
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${humanized.statusPill.className}`}
                        >
                          {humanized.statusPill.label}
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

                  <details className="pt-0.5">
                    <summary className="text-[11px] text-zinc-400 hover:text-zinc-600 cursor-pointer select-none">
                      View raw record
                    </summary>
                    <pre className="mt-2 font-mono text-[11px] text-zinc-500 whitespace-pre-wrap break-words leading-relaxed bg-zinc-50/70 rounded-xl p-3">
                      {JSON.stringify(fact, null, 2)}
                    </pre>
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
