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
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xs font-semibold text-zinc-950">
          How the 5 agents handled this
        </h2>
        <span className="text-[11px] text-zinc-400">
          Live vector flow · 2 specialists run in parallel
        </span>
      </div>

      <AgentFlowDiagram
        variant="architecture"
        stepTimings={stepTimings}
        hitlLabel={hitlLabel}
      />
    </section>
  );
}
