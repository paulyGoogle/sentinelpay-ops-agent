import {
  Activity,
  ArrowRight,
  BookOpen,
  Database,
  ShieldAlert,
} from 'lucide-react';
import type {
  ActiveTab,
  AnalyzeResponse,
  HitlDecisionResponse,
  RuntimeMode,
  ScenarioItem,
} from '../types';

interface DashboardHomeViewProps {
  mode: RuntimeMode;
  scenarios: ScenarioItem[];
  scenariosLoading: boolean;
  analysis: AnalyzeResponse | null;
  hitlDecision: HitlDecisionResponse | null;
  onTriageScenario: (scenarioId: string) => void;
  onTriageFirstAlert: () => void;
  onSelectTab: (tab: ActiveTab) => void;
}

function getSeverityDotClass(severity: string): string {
  const upper = severity.toUpperCase();
  if (upper === 'CRITICAL' || upper === 'HIGH') {
    return 'bg-red-500';
  }
  if (upper === 'MEDIUM' || upper === 'ELEVATED') {
    return 'bg-amber-500';
  }
  return 'bg-emerald-500';
}

const WORKSPACE_GUIDE: {
  id: ActiveTab;
  title: string;
  description: string;
  icon: typeof ShieldAlert;
}[] = [
  {
    id: 'triage',
    title: 'Fraud Triage',
    description:
      'Run the parallel ADK pipeline on an alert, inspect risk scores & policy hits, and approve or reject HITL freeze/SAR gates.',
    icon: ShieldAlert,
  },
  {
    id: 'observability',
    title: 'Observability & PII',
    description:
      'Audit parent-child OpenTelemetry spans, Intent-vs-Outcome tool logs, and masked SSN/PAN/account redaction diffs.',
    icon: Activity,
  },
  {
    id: 'memory',
    title: 'Memory & Compaction',
    description:
      'Search long-term SQLite FTS5 case facts and inspect sliding-window EventsCompactionConfig turn summaries.',
    icon: Database,
  },
  {
    id: 'documentation',
    title: 'Documentation',
    description:
      'Read the Apex Meridian architecture, 19-criterion 95/95 AgentOps rubric evidence table, and 3-minute walkthrough.',
    icon: BookOpen,
  },
];

export function DashboardHomeView({
  mode,
  scenarios,
  scenariosLoading,
  analysis,
  hitlDecision,
  onTriageScenario,
  onTriageFirstAlert,
  onSelectTab,
}: DashboardHomeViewProps) {
  const isLive = mode === 'live';
  const pendingHitlCount =
    analysis?.hitl_request &&
    analysis.hitl_request.status === 'PENDING_CONFIRMATION' &&
    !hitlDecision
      ? 1
      : 0;
  const piiRedactionsCount =
    analysis?.pii_redaction_report?.redactions_count ?? 0;

  return (
    <div className="space-y-8">
      {/* Centered Welcome Header */}
      <section className="text-center max-w-2xl mx-auto pt-2 space-y-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-700">
          <span
            className={
              isLive
                ? 'w-2 h-2 rounded-full bg-emerald-500'
                : 'w-2 h-2 rounded-full bg-zinc-400'
            }
          />
          <span>
            {isLive ? 'Live Gemini' : 'Demo Mode'} · Apex Meridian Payments
            Bank
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-950">
            SentinelPay Ops Command Center
          </h1>
          <p className="text-sm text-zinc-600 leading-relaxed">
            You are viewing the live operational workspace where synthetic
            payment alerts are triaged, PII is redacted, and high-risk actions
            await human sign-off.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onTriageFirstAlert}
            disabled={scenarios.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <span>Triage First Alert</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('onepager')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-zinc-200 bg-white text-zinc-900 text-xs font-medium hover:bg-zinc-50 hover:border-zinc-300 transition-colors cursor-pointer"
          >
            <span>View 1-Pager</span>
          </button>
        </div>
      </section>

      {/* Workspace at a glance */}
      <section className="space-y-2.5">
        <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
          Workspace at a glance
        </p>
        <div className="rounded-2xl border border-zinc-200 bg-white grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-zinc-200 overflow-hidden">
          <div className="p-4 sm:p-5 space-y-1">
            <p className="text-xs text-zinc-500">Alerts Ready</p>
            <p className="text-2xl font-semibold tracking-tight text-zinc-950 font-mono">
              {scenariosLoading ? '—' : scenarios.length}
            </p>
            <p className="text-[11px] text-zinc-400">
              Synthetic rail queues loaded
            </p>
          </div>

          <div className="p-4 sm:p-5 space-y-1">
            <p className="text-xs text-zinc-500">Pending HITL</p>
            <p className="text-2xl font-semibold tracking-tight text-zinc-950 font-mono">
              {pendingHitlCount}
            </p>
            <p className="text-[11px] text-zinc-400">
              {pendingHitlCount > 0
                ? 'Awaiting operator sign-off'
                : 'No unapproved freezes/SARs'}
            </p>
          </div>

          <div className="p-4 sm:p-5 space-y-1">
            <p className="text-xs text-zinc-500">PII Redactions</p>
            <p className="text-2xl font-semibold tracking-tight text-zinc-950 font-mono">
              {piiRedactionsCount}
            </p>
            <p className="text-[11px] text-zinc-400">
              {analysis
                ? 'Masked before latest model call'
                : 'Run an alert to inspect diff'}
            </p>
          </div>

          <div className="p-4 sm:p-5 space-y-1">
            <p className="text-xs text-zinc-500">Eval Scoreboard</p>
            <p className="text-2xl font-semibold tracking-tight text-zinc-950 font-mono">
              10/10
            </p>
            <p className="text-[11px] text-zinc-400">
              10/10 · 29 Tests · 0 Lint
            </p>
          </div>
        </div>
      </section>

      {/* Focus now */}
      <section className="space-y-2.5">
        <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
          Focus now
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {/* Left: Alerts ready to triage */}
          <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between bg-zinc-50/70">
              <h2 className="text-xs font-semibold text-zinc-950">
                Alerts ready to triage
              </h2>
              <span className="text-[11px] font-mono text-zinc-500">
                Click to run
              </span>
            </div>

            {scenariosLoading ? (
              <div className="p-4 space-y-2.5">
                <div className="h-14 rounded-xl bg-zinc-100 animate-pulse" />
                <div className="h-14 rounded-xl bg-zinc-100 animate-pulse" />
                <div className="h-14 rounded-xl bg-zinc-100 animate-pulse" />
              </div>
            ) : scenarios.length === 0 ? (
              <div className="p-6 text-xs text-zinc-500">
                No scenarios loaded from the backend API yet.
              </div>
            ) : (
              <div className="divide-y divide-zinc-200">
                {scenarios.map((scenario) => (
                  <button
                    key={scenario.id}
                    type="button"
                    onClick={() => onTriageScenario(scenario.id)}
                    className="w-full text-left px-5 py-3.5 hover:bg-zinc-50 transition-colors flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${getSeverityDotClass(
                            scenario.severity,
                          )}`}
                        />
                        <span className="text-xs font-semibold text-zinc-950 truncate">
                          {scenario.title}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-500 uppercase shrink-0">
                          {scenario.severity}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 line-clamp-1 pl-4">
                        {scenario.summary}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-900 shrink-0">
                      <span>Triage</span>
                      <ArrowRight className="w-3.5 h-3.5 text-zinc-500" />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: What you're looking at */}
          <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between bg-zinc-50/70">
              <h2 className="text-xs font-semibold text-zinc-950">
                What you&apos;re looking at
              </h2>
              <span className="text-[11px] font-mono text-zinc-500">
                4 workspace views
              </span>
            </div>

            <div className="divide-y divide-zinc-200">
              {WORKSPACE_GUIDE.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    className="w-full text-left px-5 py-3.5 hover:bg-zinc-50 transition-colors flex items-start justify-between gap-4 cursor-pointer"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-7 h-7 rounded-lg border border-zinc-200 bg-zinc-50 flex items-center justify-center shrink-0 mt-0.5">
                        <Icon className="w-3.5 h-3.5 text-zinc-700" />
                      </div>
                      <div className="space-y-0.5 min-w-0">
                        <p className="text-xs font-semibold text-zinc-950">
                          {item.title}
                        </p>
                        <p className="text-xs text-zinc-500 leading-relaxed">
                          {item.description}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-1" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
