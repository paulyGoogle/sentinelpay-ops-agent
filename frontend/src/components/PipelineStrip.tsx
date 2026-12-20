import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { AgentStepTrace } from '../types';
import { AgentFlowDiagram } from './AgentFlowDiagram';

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

function formatStepTiming(
  matched: AgentStepTrace | undefined,
  isRunning: boolean,
): string | undefined {
  if (isRunning) {
    return 'Working...';
  }
  if (!matched) {
    return undefined;
  }
  const ms = `${Math.round(matched.latency_ms)}ms`;
  const raw = matched.status.toLowerCase();
  const isFlagged =
    raw === 'blocked' ||
    raw === 'pending_confirmation' ||
    raw === 'hitl_pending';
  return `${isFlagged ? 'Flagged' : 'Done'} · ${ms}`;
}

export function PipelineStrip({
  steps,
  isRunning,
  hitlPending = false,
}: PipelineStripProps) {
  const [showFlowDiagram, setShowFlowDiagram] = useState(false);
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

  const stepTimings: Record<string, string> = {};
  const entries: [string, AgentStepTrace | undefined][] = [
    ['coordinator', coord],
    ['account-history', history],
    ['fraud-rules', rules],
    ['watchlist-screener', watchlist],
    ['fraud-lead', lead],
  ];

  for (const [id, matched] of entries) {
    const label = formatStepTiming(matched, isRunning);
    if (label) {
      stepTimings[id] = label;
    }
  }

  const hasRun = steps.length > 0;
  const hitlLabel = isRunning
    ? 'WAITING'
    : hitlPending
      ? 'PAUSED'
      : hasRun
        ? 'CLEAR'
        : 'HITL GATE';

  return (
    <section
      aria-label="How the 5 agents handled this"
      className="w-full space-y-4"
    >
      <div className="mx-auto w-full max-w-5xl px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200/80 bg-white px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-zinc-950">
              How the 5 agents handled this
            </h2>
            <p className="text-xs text-zinc-500">
              5 agents · 2 specialists ran in parallel
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowFlowDiagram((prev) => !prev)}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-zinc-950"
          >
            <span>
              {showFlowDiagram ? 'Hide flow diagram' : 'Show flow diagram'}
            </span>
            {showFlowDiagram ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {showFlowDiagram ? (
        <div className="w-full px-6 lg:px-10">
          <AgentFlowDiagram
            variant="architecture"
            stepTimings={stepTimings}
            hitlLabel={hitlLabel}
          />
        </div>
      ) : null}
    </section>
  );
}
