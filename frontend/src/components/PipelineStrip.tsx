import { ArrowDown } from 'lucide-react';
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

function StatusLabel({
  matched,
  isRunning,
  prefix = 'Done',
}: {
  matched: AgentStepTrace | undefined;
  isRunning: boolean;
  prefix?: string;
}) {
  if (isRunning) {
    return (
      <span className="text-[11px] font-mono text-zinc-500">Working...</span>
    );
  }
  if (!matched) {
    return (
      <span className="text-[11px] font-mono text-zinc-400">Waiting</span>
    );
  }
  const ms = `${Math.round(matched.latency_ms)}ms`;
  const raw = matched.status.toLowerCase();
  const isFlagged =
    raw === 'blocked' ||
    raw === 'pending_confirmation' ||
    raw === 'hitl_pending';

  return (
    <span
      className={
        isFlagged
          ? 'text-[11px] font-mono text-amber-700'
          : 'text-[11px] font-mono text-emerald-700'
      }
    >
      {isFlagged ? 'Flagged' : prefix} · {ms}
    </span>
  );
}

export function PipelineStrip({
  steps,
  isRunning,
  hitlPending = false,
}: PipelineStripProps) {
  const coord = findStep(steps, 'fraud_ops_coordinator', [
    'coordinator',
    'intake',
    'guardrail',
  ]);
  const history = findStep(steps, 'alert_enrichment_agent', [
    'enrichment',
    'enrich',
    'history',
  ]);
  const rules = findStep(steps, 'policy_rules_evaluator', ['policy', 'rules']);
  const watchlist = findStep(steps, 'sanctions_and_anomaly_checker', [
    'sanction',
    'watchlist',
    'anomaly',
  ]);
  const lead = findStep(steps, 'fraud_disposition_reasoner', [
    'disposition',
    'reasoner',
    'synthesis',
  ]);

  const hasRun = steps.length > 0;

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

      <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 sm:p-6 space-y-3">
        {/* Tier 1: 1. Coordinator + 2. Account History */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl bg-sky-50/60 p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-950">
                1. Coordinator
              </span>
              <StatusLabel matched={coord} isRunning={isRunning} />
            </div>
            <p className="text-xs text-zinc-600">
              Masked private numbers and checked note safety.
            </p>
          </div>

          <div className="rounded-xl bg-sky-50/60 p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-950">
                2. Account History
              </span>
              <StatusLabel matched={history} isRunning={isRunning} />
            </div>
            <p className="text-xs text-zinc-600">
              Loaded past customer spending baseline.
            </p>
          </div>
        </div>

        {/* Branching connector */}
        <div className="flex items-center justify-center gap-2 py-0.5 text-zinc-400">
          <ArrowDown className="w-3.5 h-3.5 shrink-0" />
          <span className="text-[11px] font-medium">
            Splits into 2 parallel specialists
          </span>
        </div>

        {/* Tier 2: 3. Fraud Rules + 4. Watchlist Screener */}
        <div className="rounded-xl bg-indigo-50/40 p-4 space-y-2.5">
          <p className="text-[11px] font-semibold text-indigo-950">
            Running in Parallel
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl bg-white/90 p-3.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-950">
                  3. Fraud Rules
                </span>
                <StatusLabel matched={rules} isRunning={isRunning} />
              </div>
              <p className="text-xs text-zinc-600">
                Checked split-wire limits and bank rules.
              </p>
            </div>

            <div className="rounded-xl bg-white/90 p-3.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-950">
                  4. Watchlist Screener
                </span>
                <StatusLabel matched={watchlist} isRunning={isRunning} />
              </div>
              <p className="text-xs text-zinc-600">
                Screened restricted lists and card spikes.
              </p>
            </div>
          </div>
        </div>

        {/* Converging connector */}
        <div className="flex items-center justify-center gap-2 py-0.5 text-zinc-400">
          <ArrowDown className="w-3.5 h-3.5 shrink-0" />
          <span className="text-[11px] font-medium">Combines findings</span>
        </div>

        {/* Tier 3: 5. Fraud Lead + Human Sign-Off */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl bg-emerald-50/60 p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-950">
                5. Fraud Lead
              </span>
              <StatusLabel
                matched={lead}
                isRunning={isRunning}
                prefix="Deep AI"
              />
            </div>
            <p className="text-xs text-zinc-600">
              Scored overall risk and explained why.
            </p>
          </div>

          <div className="rounded-xl bg-amber-50/60 p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-950">
                Human Sign-Off
              </span>
              <span
                className={
                  hitlPending
                    ? 'text-[11px] font-mono text-amber-800'
                    : hasRun
                      ? 'text-[11px] font-mono text-emerald-700'
                      : 'text-[11px] font-mono text-zinc-400'
                }
              >
                {isRunning
                  ? 'Waiting...'
                  : hitlPending
                    ? 'Paused'
                    : hasRun
                      ? 'Clear'
                      : 'Waiting'}
              </span>
            </div>
            <p className="text-xs text-zinc-600">
              {hitlPending
                ? 'Waiting for human approval above.'
                : hasRun
                  ? 'No freeze or report waiting.'
                  : 'Pauses account freeze and report.'}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
