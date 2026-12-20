import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Layers,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import type { AgentStepTrace } from '../types';

interface PipelineStripProps {
  steps: AgentStepTrace[];
  isRunning: boolean;
  fastModel: string;
  proModel: string;
}

interface AgentDef {
  agentName: string;
  stepLabel: string;
  title: string;
  tierBadge: string;
  defaultModel: string;
  plainDescription: string;
  matchTerms: string[];
}

function findAgentStep(
  steps: AgentStepTrace[],
  def: AgentDef,
): AgentStepTrace | undefined {
  const exact = steps.find(
    (s) => s.agent_name.toLowerCase() === def.agentName.toLowerCase(),
  );
  if (exact) {
    return exact;
  }
  return steps.find((s) => {
    const hay = `${s.agent_name} ${s.role}`.toLowerCase();
    return def.matchTerms.some((term) => hay.includes(term));
  });
}

function getAgentStatus(
  matched: AgentStepTrace | undefined,
  isRunning: boolean,
): {
  kind: 'running' | 'done' | 'flagged' | 'waiting';
  label: string;
} {
  if (isRunning) {
    return { kind: 'running', label: 'Working...' };
  }
  if (!matched) {
    return { kind: 'waiting', label: 'Waiting' };
  }
  const raw = matched.status.toLowerCase();
  if (
    raw === 'blocked' ||
    raw === 'pending_confirmation' ||
    raw === 'hitl_pending'
  ) {
    return { kind: 'flagged', label: 'Flagged' };
  }
  if (raw === 'completed' || raw === 'success' || raw === 'ok') {
    return { kind: 'done', label: 'Done' };
  }
  return { kind: 'done', label: 'Done' };
}

function AgentCard({
  def,
  matched,
  isRunning,
  highlightPro = false,
}: {
  def: AgentDef;
  matched: AgentStepTrace | undefined;
  isRunning: boolean;
  highlightPro?: boolean;
}) {
  const status = getAgentStatus(matched, isRunning);

  const cardClass =
    status.kind === 'flagged'
      ? 'rounded-xl border border-amber-300 bg-amber-50/70 p-3.5 flex flex-col justify-between gap-3 h-full'
      : status.kind === 'done'
        ? 'rounded-xl border border-zinc-200 bg-white p-3.5 flex flex-col justify-between gap-3 h-full'
        : highlightPro
          ? 'rounded-xl border border-zinc-300 bg-zinc-50/60 p-3.5 flex flex-col justify-between gap-3 h-full'
          : 'rounded-xl border border-zinc-200 bg-white p-3.5 flex flex-col justify-between gap-3 h-full';

  return (
    <div className={cardClass}>
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span
            className={
              highlightPro
                ? 'text-[10px] font-mono font-medium px-2 py-0.5 rounded-full bg-zinc-950 text-white'
                : 'text-[10px] font-mono font-medium px-2 py-0.5 rounded-full border border-zinc-200 bg-zinc-50 text-zinc-700'
            }
          >
            {def.tierBadge}
          </span>

          <span
            className={
              status.kind === 'done'
                ? 'inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700'
                : status.kind === 'flagged'
                  ? 'inline-flex items-center gap-1 text-[11px] font-medium text-amber-800'
                  : status.kind === 'running'
                    ? 'inline-flex items-center gap-1 text-[11px] font-medium text-zinc-700'
                    : 'inline-flex items-center gap-1 text-[11px] text-zinc-400'
            }
          >
            {status.kind === 'running' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : status.kind === 'done' ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : status.kind === 'flagged' ? (
              <ShieldAlert className="w-3.5 h-3.5" />
            ) : (
              <Clock className="w-3.5 h-3.5" />
            )}
            <span>{status.label}</span>
          </span>
        </div>

        <div>
          <p className="text-[10px] font-mono text-zinc-400">{def.stepLabel}</p>
          <p className="text-xs font-semibold text-zinc-950 leading-snug mt-0.5">
            {def.title}
          </p>
        </div>

        <p className="text-[11px] text-zinc-600 leading-relaxed">
          {matched?.summary || def.plainDescription}
        </p>
      </div>

      <div className="pt-2 border-t border-zinc-100 flex items-center justify-between gap-2 text-[10px] font-mono text-zinc-500">
        <span className="truncate">{matched?.model ?? def.defaultModel}</span>
        <span className="shrink-0 text-zinc-700">
          {matched ? `${Math.round(matched.latency_ms)}ms` : '—'}
        </span>
      </div>
    </div>
  );
}

export function PipelineStrip({
  steps,
  isRunning,
  fastModel,
  proModel,
}: PipelineStripProps) {
  const coordinatorAgent: AgentDef = {
    agentName: 'fraud_ops_coordinator',
    stepLabel: 'Step 1 · Agent 1',
    title: 'Coordinator Agent',
    tierBadge: 'Fast AI',
    defaultModel: fastModel,
    plainDescription:
      'Masks card/SSN numbers and blocks fake tricks hidden inside payment notes.',
    matchTerms: ['coordinator', 'intake', 'guardrail'],
  };

  const historyAgent: AgentDef = {
    agentName: 'alert_enrichment_agent',
    stepLabel: 'Step 2 · Agent 2',
    title: 'Account History Agent',
    tierBadge: 'Fast AI',
    defaultModel: fastModel,
    plainDescription:
      'Loads past spending baseline and prepares payment details.',
    matchTerms: ['enrichment', 'enrich', 'history'],
  };

  const rulesAgent: AgentDef = {
    agentName: 'policy_rules_evaluator',
    stepLabel: 'Agent 3',
    title: 'Bank Fraud Rules Checker',
    tierBadge: 'Fast AI',
    defaultModel: fastModel,
    plainDescription:
      'Checks split-wire patterns and bank fraud limits.',
    matchTerms: ['policy', 'rules'],
  };

  const watchlistAgent: AgentDef = {
    agentName: 'sanctions_and_anomaly_checker',
    stepLabel: 'Agent 4',
    title: 'Watchlist & Risk Screener',
    tierBadge: 'Fast AI',
    defaultModel: fastModel,
    plainDescription:
      'Screens restricted receiver lists and sudden overseas card spikes.',
    matchTerms: ['sanction', 'watchlist', 'anomaly'],
  };

  const leadAgent: AgentDef = {
    agentName: 'fraud_disposition_reasoner',
    stepLabel: 'Step 4 · Agent 5',
    title: 'Fraud Lead Agent',
    tierBadge: 'Deep AI · Pro',
    defaultModel: proModel,
    plainDescription:
      'Explains fraud risk in plain English and pauses account freezes or suspicious activity reports at the Human Sign-Off Gate.',
    matchTerms: ['disposition', 'reasoner', 'synthesis'],
  };

  const coordStep = findAgentStep(steps, coordinatorAgent);
  const historyStep = findAgentStep(steps, historyAgent);
  const rulesStep = findAgentStep(steps, rulesAgent);
  const watchlistStep = findAgentStep(steps, watchlistAgent);
  const leadStep = findAgentStep(steps, leadAgent);

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-zinc-950">
              How the 5 AI Agents Work Together
            </h2>
            <span className="px-2.5 py-0.5 rounded-full border border-zinc-200 bg-zinc-50 text-[11px] font-mono text-zinc-600">
              5 AI Agents · 1 Sequential Flow · 2 Parallel Specialists · Human
              Approval Gate
            </span>
          </div>
        </div>

        <div className="text-[11px] font-mono">
          {isRunning ? (
            <span className="inline-flex items-center gap-1.5 text-zinc-800">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Working...</span>
            </span>
          ) : steps.length > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-700">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Done · {steps.length} steps</span>
            </span>
          ) : (
            <span className="text-zinc-400">Waiting</span>
          )}
        </div>
      </div>

      <div className="flex flex-col xl:flex-row items-stretch gap-2.5">
        <div className="xl:w-52 shrink-0">
          <AgentCard
            def={coordinatorAgent}
            matched={coordStep}
            isRunning={isRunning}
          />
        </div>

        <div className="hidden xl:flex items-center justify-center text-zinc-300 shrink-0">
          <ArrowRight className="w-4 h-4" />
        </div>

        <div className="xl:w-52 shrink-0">
          <AgentCard
            def={historyAgent}
            matched={historyStep}
            isRunning={isRunning}
          />
        </div>

        <div className="hidden xl:flex items-center justify-center text-zinc-300 shrink-0">
          <ArrowRight className="w-4 h-4" />
        </div>

        {/* Step 3: Agents 3 & 4 Running in Parallel */}
        <div className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50/90 p-3 space-y-2.5 min-w-0">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-800">
              <Layers className="w-3.5 h-3.5 text-zinc-600" />
              <span>Step 3 · Agents 3 &amp; 4</span>
            </span>
            <span className="px-2 py-0.5 rounded-full border border-zinc-200 bg-white text-[10px] font-mono text-zinc-600">
              Running in Parallel · Fast AI
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <AgentCard
              def={rulesAgent}
              matched={rulesStep}
              isRunning={isRunning}
            />
            <AgentCard
              def={watchlistAgent}
              matched={watchlistStep}
              isRunning={isRunning}
            />
          </div>
        </div>

        <div className="hidden xl:flex items-center justify-center text-zinc-300 shrink-0">
          <ArrowRight className="w-4 h-4" />
        </div>

        <div className="xl:w-60 shrink-0">
          <AgentCard
            def={leadAgent}
            matched={leadStep}
            isRunning={isRunning}
            highlightPro
          />
        </div>
      </div>
    </section>
  );
}
