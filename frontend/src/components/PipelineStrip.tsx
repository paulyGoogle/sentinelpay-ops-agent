import type { AgentStepTrace } from '../types';

interface PipelineStripProps {
  steps: AgentStepTrace[];
  isRunning: boolean;
  hitlPending?: boolean;
}

function findStep(
  steps: AgentStepTrace[],
  agentName: string,
  terms: string[],
): AgentStepTrace | undefined {
  const exact = steps.find(
    (s) => s.agent_name.toLowerCase() === agentName.toLowerCase(),
  );
  if (exact) {
    return exact;
  }
  return steps.find((s) => {
    const hay = `${s.agent_name} ${s.role}`.toLowerCase();
    return terms.some((t) => hay.includes(t));
  });
}

function StatusMeta({
  matched,
  isRunning,
  prefix,
}: {
  matched: AgentStepTrace | undefined;
  isRunning: boolean;
  prefix?: string;
}) {
  if (isRunning) {
    return <span className="text-[11px] font-mono text-zinc-500">Working...</span>;
  }
  if (!matched) {
    return <span className="text-[11px] font-mono text-zinc-400">Waiting</span>;
  }
  const ms = `${Math.round(matched.latency_ms)}ms`;
  const raw = matched.status.toLowerCase();
  const stateLabel =
    raw === 'blocked' || raw === 'pending_confirmation' || raw === 'hitl_pending'
      ? 'Flagged'
      : prefix ?? 'Done';

  return (
    <span
      className={
        stateLabel === 'Flagged'
          ? 'text-[11px] font-mono text-amber-700'
          : 'text-[11px] font-mono text-emerald-700'
      }
    >
      {stateLabel} · {ms}
    </span>
  );
}

export function PipelineStrip({
  steps,
  isRunning,
  hitlPending = false,
}: PipelineStripProps) {
  const coord = findStep(steps, 'fraud_ops_coordinator', ['coordinator', 'intake', 'guardrail']);
  const history = findStep(steps, 'alert_enrichment_agent', ['enrichment', 'enrich', 'history']);
  const rules = findStep(steps, 'policy_rules_evaluator', ['policy', 'rules']);
  const watchlist = findStep(steps, 'sanctions_and_anomaly_checker', ['sanction', 'watchlist', 'anomaly']);
  const lead = findStep(steps, 'fraud_disposition_reasoner', ['disposition', 'reasoner', 'synthesis']);

  return (
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xs font-semibold text-zinc-950">
          How the 5 agents handled this
        </h2>
        <span className="text-[11px] text-zinc-400">
          Runs in order · 2 specialists run in parallel
        </span>
      </div>

      <div className="rounded-2xl border border-zinc-200/80 bg-white grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-zinc-100 overflow-hidden">
        {/* Col 1: Coordinator */}
        <div className="p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-zinc-950">
              1. Coordinator
            </span>
            <StatusMeta matched={coord} isRunning={isRunning} />
          </div>
          <p className="text-xs text-zinc-500 leading-relaxed">
            Masked card/SSN &amp; blocked note tricks.
          </p>
        </div>

        {/* Col 2: Account History */}
        <div className="p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-zinc-950">
              2. Account History
            </span>
            <StatusMeta matched={history} isRunning={isRunning} />
          </div>
          <p className="text-xs text-zinc-500 leading-relaxed">
            Checked past customer spending baseline.
          </p>
        </div>

        {/* Col 3: 3 & 4 Parallel Checkers */}
        <div className="p-4 bg-zinc-50/60 flex flex-col justify-between">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-950">
                3. Bank Fraud Rules
              </span>
              <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                Parallel
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-zinc-500 leading-relaxed">
                Checked split-wire limits &amp; rules.
              </p>
              <span className="text-[11px] font-mono text-zinc-500 shrink-0">
                {isRunning ? '...' : rules ? `${Math.round(rules.latency_ms)}ms` : '—'}
              </span>
            </div>
          </div>

          <div className="border-t border-zinc-200/60 pt-2.5 mt-2.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-950">
                4. Watchlist &amp; Risk Screener
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-zinc-500 leading-relaxed">
                Screened watchlists &amp; overseas activity.
              </p>
              <span className="text-[11px] font-mono text-zinc-500 shrink-0">
                {isRunning ? '...' : watchlist ? `${Math.round(watchlist.latency_ms)}ms` : '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Col 4: Fraud Lead */}
        <div className="p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-zinc-950">
              5. Fraud Lead
            </span>
            <StatusMeta
              matched={lead}
              isRunning={isRunning}
              prefix="Deep AI"
            />
          </div>
          <p className="text-xs text-zinc-500 leading-relaxed">
            {hitlPending
              ? 'Scored risk & paused for human sign-off.'
              : 'Scored risk & recommended next step.'}
          </p>
        </div>
      </div>
    </section>
  );
}
