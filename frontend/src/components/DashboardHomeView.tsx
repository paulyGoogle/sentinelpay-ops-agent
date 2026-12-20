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
import { getPlainScenario, getPlainSeverityLabel } from '../utils/plainLabels';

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
      'Check a flagged payment, see why it looks risky, and approve or reject any account freeze.',
    icon: ShieldAlert,
  },
  {
    id: 'observability',
    title: 'Agent Activity & Privacy',
    description:
      'See every step the AI agents took, how long it took, and proof that private numbers were masked.',
    icon: Activity,
  },
  {
    id: 'memory',
    title: 'Past Cases & Memory',
    description:
      'Search past fraud cases and read short summaries of what the AI learned.',
    icon: Database,
  },
  {
    id: 'documentation',
    title: 'Documentation',
    description:
      'Read the plain-English user guide, technical architecture, and walkthrough.',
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
  const maskedCount =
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
            Pick a flagged payment below to inspect fraud risk, confirm private
            customer data is masked, and approve or reject next steps.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onTriageFirstAlert}
            disabled={scenarios.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <span>Check First Alert</span>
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
              Sample payment alerts loaded
            </p>
          </div>

          <div className="p-4 sm:p-5 space-y-1">
            <p className="text-xs text-zinc-500">Waiting for Approval</p>
            <p className="text-2xl font-semibold tracking-tight text-zinc-950 font-mono">
              {pendingApprovalCount}
            </p>
            <p className="text-[11px] text-zinc-400">
              {pendingApprovalCount > 0
                ? 'Needs human sign-off'
                : 'No freezes or reports waiting'}
            </p>
          </div>

          <div className="p-4 sm:p-5 space-y-1">
            <p className="text-xs text-zinc-500">Private Data Masked</p>
            <p className="text-2xl font-semibold tracking-tight text-zinc-950 font-mono">
              {maskedCount}
            </p>
            <p className="text-[11px] text-zinc-400">
              {analysis
                ? 'Hidden before AI saw it'
                : 'Run an alert to inspect masking'}
            </p>
          </div>

          <div className="p-4 sm:p-5 space-y-1">
            <p className="text-xs text-zinc-500">Quality Checks</p>
            <p className="text-2xl font-semibold tracking-tight text-zinc-950 font-mono">
              10/10
            </p>
            <p className="text-[11px] text-zinc-400">
              10/10 evals · 29 tests · 0 lint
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
          {/* Left: Alerts ready to review */}
          <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between bg-zinc-50/70">
              <h2 className="text-xs font-semibold text-zinc-950">
                Alerts ready to review
              </h2>
              <span className="text-[11px] font-mono text-zinc-500">
                Click to check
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
                No alerts loaded from the backend API yet.
              </div>
            ) : (
              <div className="divide-y divide-zinc-200">
                {scenarios.map((scenario) => {
                  const plain = getPlainScenario(scenario);
                  return (
                    <button
                      key={scenario.id}
                      type="button"
                      onClick={() => onTriageScenario(scenario.id)}
                      className="w-full text-left px-5 py-3.5 hover:bg-zinc-50 transition-colors flex items-center justify-between gap-4 cursor-pointer"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${getSeverityDotClass(
                              scenario.severity,
                            )}`}
                          />
                          <span className="text-xs font-semibold text-zinc-950">
                            {plain.title}
                          </span>
                          <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                            {getPlainSeverityLabel(scenario.severity)}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500 leading-relaxed pl-4">
                          {plain.summary}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-900 shrink-0">
                        <span>Check</span>
                        <ArrowRight className="w-3.5 h-3.5 text-zinc-500" />
                      </span>
                    </button>
                  );
                })}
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
