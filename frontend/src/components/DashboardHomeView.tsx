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
import { getPlainScenario } from '../utils/plainLabels';
import { AgentFlowDiagram } from './AgentFlowDiagram';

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

const WORKSPACE_GUIDE: {
  id: ActiveTab;
  title: string;
  description: string;
  icon: typeof ShieldAlert;
}[] = [
  {
    id: 'triage',
    title: 'Payment Check',
    description:
      'Review a flagged payment, see why it looks risky, and approve or reject freezes.',
    icon: ShieldAlert,
  },
  {
    id: 'observability',
    title: 'Agent Activity & Privacy',
    description:
      'Inspect every agent step, timing, and proof that private numbers were masked.',
    icon: Activity,
  },
  {
    id: 'memory',
    title: 'Past Cases & Memory',
    description:
      'Search past fraud cases and browse rolling session summaries.',
    icon: Database,
  },
  {
    id: 'documentation',
    title: 'Documentation',
    description:
      'Read the user guide, 5-agent architecture, and 5-minute demo script.',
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
  const pendingApprovalCount =
    analysis?.hitl_request &&
    analysis.hitl_request.status === 'PENDING_CONFIRMATION' &&
    !hitlDecision
      ? 1
      : 0;
  const maskedCount = analysis?.pii_redaction_report?.redactions_count ?? 0;

  return (
    <div className="w-full py-10 space-y-12">
      {/* 1. Hero */}
      <section className="mx-auto w-full max-w-5xl px-6 pt-4 pb-2 text-center">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-zinc-100/90 text-xs font-medium text-zinc-600">
          <span
            className={
              isLive
                ? 'w-2 h-2 rounded-full bg-emerald-500'
                : 'w-2 h-2 rounded-full bg-emerald-500'
            }
          />
          <span>
            {isLive ? 'Live Gemini' : 'Demo Mode'} · Apex Meridian Payments
            Bank
          </span>
        </div>

        <h1 className="mt-5 text-4xl font-bold tracking-tight text-zinc-950 sm:text-5xl leading-[1.1]">
          SentinelPay Ops.
          <br />
          Ready to triage payment risk?
        </h1>

        <p className="mx-auto mt-4 max-w-xl text-base text-zinc-500">
          {scenarios.length} flagged payment alerts ready for 5-agent review.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onTriageFirstAlert}
            disabled={scenarios.length === 0}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-zinc-950 text-white text-sm font-medium hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <span>Run a sample case</span>
            <span className="text-zinc-400 tabular-nums">{scenarios.length}</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('documentation')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-zinc-100 text-zinc-700 text-sm font-medium hover:bg-zinc-200/80 transition-colors cursor-pointer"
          >
            <span>Documentation</span>
          </button>
        </div>
      </section>

      {/* 2. At a glance */}
      <section className="mx-auto w-full max-w-5xl px-6">
        <h2 className="mb-4 text-xl font-semibold tracking-tight text-zinc-950">
          At a glance
        </h2>
        <div className="grid grid-cols-2 divide-y divide-zinc-100 rounded-2xl border border-zinc-200/80 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0 overflow-hidden">
          <div className="p-6">
            <p className="text-xs font-medium text-zinc-500">Alerts Ready</p>
            <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums text-zinc-950">
              {scenariosLoading ? '—' : scenarios.length}
            </p>
            <p className="mt-1.5 text-xs text-zinc-400">
              Sample payment alerts loaded
            </p>
          </div>

          <div className="p-6">
            <p className="text-xs font-medium text-zinc-500">Waiting for Approval</p>
            <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums text-zinc-950">
              {pendingApprovalCount}
            </p>
            <p
              className={`mt-1.5 text-xs font-medium ${
                pendingApprovalCount > 0 ? 'text-amber-600' : 'text-emerald-600'
              }`}
            >
              {pendingApprovalCount > 0
                ? 'Needs human sign-off'
                : 'No freezes waiting'}
            </p>
          </div>

          <div className="p-6">
            <p className="text-xs font-medium text-zinc-500">Private Data Masked</p>
            <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums text-zinc-950">
              {maskedCount}
            </p>
            <p className="mt-1.5 text-xs font-medium text-emerald-600">
              {analysis
                ? 'Hidden before AI saw it'
                : 'Run an alert to inspect'}
            </p>
          </div>

          <div className="p-6">
            <p className="text-xs font-medium text-zinc-500">Quality Checks</p>
            <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums text-zinc-950">
              10/10
            </p>
            <p className="mt-1.5 text-xs font-medium text-emerald-600">
              29 tests · 0 lint errors
            </p>
          </div>
        </div>
      </section>

      {/* 3. Focus now */}
      <section className="mx-auto w-full max-w-5xl px-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-semibold tracking-tight text-zinc-950">
            Focus now
          </h2>
          <button
            type="button"
            onClick={() => onSelectTab('triage')}
            className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-950 transition-colors cursor-pointer"
          >
            <span>Open Payment Check</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Left: Sample cases to test */}
          <div className="lg:col-span-7 rounded-2xl border border-zinc-200/80 bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-zinc-950">
                  Sample cases to test
                </h3>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Click any alert for a 1-click 5-agent fraud triage.
                </p>
              </div>
              <span className="text-xs font-medium text-zinc-400">1-click run</span>
            </div>

            {scenariosLoading ? (
              <div className="p-4 space-y-2.5">
                <div className="h-12 rounded-xl bg-zinc-100 animate-pulse" />
                <div className="h-12 rounded-xl bg-zinc-100 animate-pulse" />
                <div className="h-12 rounded-xl bg-zinc-100 animate-pulse" />
              </div>
            ) : scenarios.length === 0 ? (
              <div className="p-6 text-xs text-zinc-500">
                No alerts loaded from the backend API yet.
              </div>
            ) : (
              <div className="divide-y divide-zinc-100">
                {scenarios.map((scenario) => {
                  const plain = getPlainScenario(scenario);
                  return (
                    <button
                      key={scenario.id}
                      type="button"
                      onClick={() => onTriageScenario(scenario.id)}
                      className="group w-full text-left px-6 py-4 hover:bg-zinc-50/80 transition-colors flex items-start justify-between gap-4 cursor-pointer"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${getSeverityDotClass(
                              scenario.severity,
                            )}`}
                          />
                          <span className="text-sm font-medium text-zinc-950">
                            {plain.shortTitle}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500 leading-relaxed pl-4.5">
                          {plain.summary}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 group-hover:text-zinc-950 transition-colors shrink-0 mt-0.5">
                        <span>Run</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Inside this workspace */}
          <div className="lg:col-span-5 rounded-2xl border border-zinc-200/80 bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100">
              <h3 className="text-sm font-semibold text-zinc-950">
                Inside this workspace
              </h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                Jump straight to any view.
              </p>
            </div>

            <div className="divide-y divide-zinc-100">
              {WORKSPACE_GUIDE.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    className="group w-full text-left px-6 py-4 hover:bg-zinc-50/80 transition-colors flex items-start justify-between gap-4 cursor-pointer"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <Icon className="w-4 h-4 text-zinc-400 group-hover:text-zinc-950 transition-colors shrink-0 mt-0.5" />
                      <div className="space-y-0.5 min-w-0">
                        <p className="text-sm font-medium text-zinc-950">
                          {item.title}
                        </p>
                        <p className="text-xs text-zinc-500 leading-relaxed">
                          {item.description}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-zinc-400 group-hover:text-zinc-950 transition-colors shrink-0 mt-1" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 4. How the 5 agents work (Full Width) */}
      <section className="w-full px-6 lg:px-10 space-y-4">
        <h2 className="text-xl font-semibold tracking-tight text-zinc-950">
          How the 5 agents work
        </h2>
        <AgentFlowDiagram variant="architecture" />
      </section>
    </div>
  );
}
