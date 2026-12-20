import { ArrowRight, CheckCircle2, Clock, Loader2, ShieldAlert } from 'lucide-react';
import type { AgentStepTrace } from '../types';

interface PipelineStripProps {
  steps: AgentStepTrace[];
  isRunning: boolean;
  fastModel: string;
  proModel: string;
}

interface PipelineStageDef {
  key: string;
  title: string;
  tierLabel: string;
  defaultModel: string;
  matchTerms: string[];
}

export function PipelineStrip({
  steps,
  isRunning,
  fastModel,
  proModel,
}: PipelineStripProps) {
  const stageDefs: PipelineStageDef[] = [
    {
      key: 'coordinator',
      title: 'Coordinator',
      tierLabel: 'Flash',
      defaultModel: fastModel,
      matchTerms: ['coordinator', 'intake', 'router', 'triage'],
    },
    {
      key: 'enrichment',
      title: 'Alert Enrichment',
      tierLabel: 'Flash',
      defaultModel: fastModel,
      matchTerms: ['enrich', 'enrichment', 'velocity', 'context'],
    },
    {
      key: 'parallel',
      title: 'Policy + Sanctions',
      tierLabel: 'Parallel Flash',
      defaultModel: fastModel,
      matchTerms: ['policy', 'sanction', 'parallel', 'watchlist', 'compliance'],
    },
    {
      key: 'reasoner',
      title: 'Disposition Reasoner',
      tierLabel: 'Pro',
      defaultModel: proModel,
      matchTerms: ['disposition', 'reasoner', 'pro', 'adjudicat', 'synthesis'],
    },
  ];

  const matchStepForStage = (stage: PipelineStageDef, index: number): AgentStepTrace | undefined => {
    const byTerm = steps.find((s) => {
      const hay = `${s.agent_name} ${s.role}`.toLowerCase();
      return stage.matchTerms.some((t) => hay.includes(t));
    });
    if (byTerm) {
      return byTerm;
    }
    return steps[index];
  };

  return (
    <section className="rounded-xl border border-neutral-200 bg-white p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold tracking-tight text-neutral-950">
            ADK Multi-Agent Pipeline
          </span>
          <span className="text-[11px] font-mono text-neutral-500">
            SequentialAgent · ParallelAgent · Tiered Routing
          </span>
        </div>
        {isRunning ? (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-neutral-700">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Executing agents...
          </span>
        ) : steps.length > 0 ? (
          <span className="text-[11px] font-mono text-neutral-500">
            {steps.length} trace step{steps.length === 1 ? '' : 's'}
          </span>
        ) : (
          <span className="text-[11px] font-mono text-neutral-400">Ready</span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        {stageDefs.map((stage, idx) => {
          const matched = matchStepForStage(stage, idx);
          const status = isRunning
            ? 'running'
            : matched
              ? matched.status.toLowerCase()
              : 'idle';
          const isCompleted =
            status === 'completed' || status === 'success' || status === 'ok';
          const isBlocked =
            status === 'blocked' ||
            status === 'pending_confirmation' ||
            status === 'hitl_pending';

          return (
            <div key={stage.key} className="relative flex items-stretch gap-2">
              <div
                className={
                  isCompleted
                    ? 'flex-1 rounded-lg border border-neutral-200 bg-stone-50/70 p-3 flex flex-col justify-between'
                    : isBlocked
                      ? 'flex-1 rounded-lg border border-amber-300 bg-amber-50/60 p-3 flex flex-col justify-between'
                      : 'flex-1 rounded-lg border border-neutral-200 bg-white p-3 flex flex-col justify-between'
                }
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[11px] font-mono font-medium px-1.5 py-0.5 rounded border border-neutral-200 bg-white text-neutral-700">
                      {stage.tierLabel}
                    </span>
                    {isRunning ? (
                      <Loader2 className="w-3.5 h-3.5 text-neutral-700 animate-spin" />
                    ) : isCompleted ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                    ) : isBlocked ? (
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-700" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-neutral-300" />
                    )}
                  </div>

                  <p className="text-xs font-semibold text-neutral-950 tracking-tight">
                    {stage.title}
                  </p>
                  <p className="text-[11px] font-mono text-neutral-500 truncate mt-0.5">
                    {matched?.model ?? stage.defaultModel}
                  </p>

                  {matched?.summary ? (
                    <p className="text-[11px] text-neutral-600 mt-2 line-clamp-2 leading-relaxed">
                      {matched.summary}
                    </p>
                  ) : null}
                </div>

                <div className="mt-2.5 pt-2 border-t border-neutral-200/80 flex items-center justify-between gap-1">
                  <span className="text-[10px] font-mono text-neutral-500 truncate">
                    {matched?.tools_called?.length
                      ? matched.tools_called.join(', ')
                      : 'awaiting run'}
                  </span>
                  {matched ? (
                    <span className="text-[10px] font-mono text-neutral-700 shrink-0">
                      {Math.round(matched.latency_ms)}ms
                    </span>
                  ) : null}
                </div>
              </div>

              {idx < stageDefs.length - 1 ? (
                <div className="hidden md:flex items-center text-neutral-300 -mr-1">
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
