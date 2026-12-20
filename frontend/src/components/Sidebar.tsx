import {
  Activity,
  BookOpen,
  Database,
  Home,
  KeyRound,
  ShieldAlert,
} from 'lucide-react';
import type { ActiveTab, RuntimeMode, ScenarioItem } from '../types';
import { getPlainScenario } from '../utils/plainLabels';

interface SidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  scenarios: ScenarioItem[];
  selectedScenarioId: string | null;
  onSelectScenario: (scenarioId: string) => void;
  scenariosLoading: boolean;
  hasSampleResult: boolean;
  selectedAgentId: string;
  onSelectAgent: (agentId: string) => void;
  mode: RuntimeMode;
  fastModel: string;
  proModel: string;
  hasRuntimeKey: boolean;
  maskedKey: string | null;
  onOpenModelsModal: () => void;
}

const SIDEBAR_AGENTS = [
  { id: 'coordinator', label: '1. Coordinator', parallel: false },
  { id: 'account-history', label: '2. Account History', parallel: false },
  { id: 'fraud-rules', label: '3. Fraud Rules', parallel: true },
  { id: 'watchlist-screener', label: '4. Watchlist Screener', parallel: true },
  { id: 'fraud-lead', label: '5. Fraud Lead', parallel: false },
] as const;

function severityDotClass(severity: string): string {
  const normalized = severity.toUpperCase();
  if (normalized === 'CRITICAL') {
    return 'bg-rose-500';
  }
  if (normalized === 'HIGH') {
    return 'bg-amber-500';
  }
  if (normalized === 'LOW' || normalized === 'PASS' || normalized === 'CLEAR') {
    return 'bg-emerald-500';
  }
  return 'bg-zinc-400';
}

export function Sidebar({
  activeTab,
  onSelectTab,
  scenarios,
  selectedScenarioId,
  onSelectScenario,
  scenariosLoading,
  hasSampleResult,
  selectedAgentId,
  onSelectAgent,
  mode,
  fastModel,
  proModel,
  hasRuntimeKey,
  maskedKey,
  onOpenModelsModal,
}: SidebarProps) {
  const isLive = mode === 'live';

  const navItemClass = (isActive: boolean) =>
    isActive
      ? 'flex w-full cursor-pointer items-center gap-2.5 rounded-lg bg-zinc-200/60 px-3 py-2 text-left text-xs font-medium text-zinc-950 transition-colors'
      : 'flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100/80 hover:text-zinc-950';

  return (
    <aside className="flex w-full shrink-0 flex-col justify-between border-b border-zinc-200 bg-zinc-50/80 lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:border-r lg:border-b-0">
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-3.5">
        {/* Top App Mark + Home */}
        <div className="space-y-3">
          <div className="flex items-center gap-2.5 px-1">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-950 text-white">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-3.5 w-3.5"
                aria-label="SentinelPay Ops Logo"
              >
                <polygon
                  points="12,2 20.66,7 20.66,17 12,22 3.34,17 3.34,7"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                />
                <polyline
                  points="6.5,12.5 9.5,12.5 11,9 13,15 14.5,12.5 17.5,12.5"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div>
              <p className="text-xs font-semibold tracking-tight text-zinc-950">
                SentinelPay Ops
              </p>
              <p className="text-[10px] text-zinc-500">Apex Meridian Bank</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className={navItemClass(activeTab === 'home')}
          >
            <Home
              className={
                activeTab === 'home'
                  ? 'h-4 w-4 text-zinc-950'
                  : 'h-4 w-4 text-zinc-400'
              }
            />
            <span>Home</span>
          </button>
        </div>

        {/* OPERATIONS */}
        <div className="space-y-1.5">
          <p className="px-2 text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
            OPERATIONS
          </p>

          <button
            type="button"
            onClick={() => onSelectTab('triage')}
            className={navItemClass(activeTab === 'triage' && !hasSampleResult)}
          >
            <ShieldAlert
              className={
                activeTab === 'triage' && !hasSampleResult
                  ? 'h-4 w-4 text-zinc-950 shrink-0'
                  : 'h-4 w-4 text-zinc-400 shrink-0'
              }
            />
            <span className="whitespace-nowrap">Payment Check</span>
          </button>

          <div>
            <div className="px-2.5 pt-3 pb-1 text-[10px] font-medium uppercase tracking-wider text-zinc-400">
              SAMPLE CASES
            </div>
            {scenariosLoading ? (
              <div className="space-y-1.5 px-1">
                <div className="h-7 animate-pulse rounded-lg bg-zinc-200/70" />
                <div className="h-7 animate-pulse rounded-lg bg-zinc-200/70" />
                <div className="h-7 animate-pulse rounded-lg bg-zinc-200/70" />
              </div>
            ) : scenarios.length === 0 ? (
              <p className="px-2.5 py-1 text-[11px] text-zinc-400">
                No alerts loaded yet.
              </p>
            ) : (
              <div className="space-y-0.5 pl-1.5">
                {scenarios.map((scenario) => {
                  const isSelected =
                    activeTab === 'triage' &&
                    hasSampleResult &&
                    scenario.id === selectedScenarioId;
                  const plain = getPlainScenario(scenario);
                  return (
                    <button
                      key={scenario.id}
                      type="button"
                      onClick={() => onSelectScenario(scenario.id)}
                      className={
                        isSelected
                          ? 'flex w-full cursor-pointer items-center gap-2 rounded-lg bg-zinc-200/60 px-2.5 py-1.5 text-left text-[11px] font-medium text-zinc-950 whitespace-nowrap'
                          : 'flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100/80 hover:text-zinc-950 whitespace-nowrap'
                      }
                    >
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${severityDotClass(
                          scenario.severity,
                        )}`}
                      />
                      <span>{plain.shortTitle}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* AGENTS: How it works */}
        <div>
          <div className="px-2.5 pt-3 pb-1 text-[10px] font-medium tracking-wider text-zinc-400">
            <span className="uppercase">AGENTS:</span> How it works
          </div>
          <div className="space-y-0.5 pl-1.5">
            {SIDEBAR_AGENTS.map((ag) => {
              const isSelected =
                activeTab === 'agent' && selectedAgentId === ag.id;
              return (
                <button
                  key={ag.id}
                  type="button"
                  onClick={() => onSelectAgent(ag.id)}
                  className={
                    isSelected
                      ? 'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg bg-zinc-200/60 px-2.5 py-1.5 text-left text-[11px] font-medium text-zinc-950 whitespace-nowrap'
                      : 'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100/80 hover:text-zinc-950 whitespace-nowrap'
                  }
                >
                  <span>{ag.label}</span>
                  {ag.parallel ? (
                    <span className="text-[10px] text-zinc-400">parallel</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {/* INSIGHTS */}
        <div className="space-y-1">
          <p className="px-2 text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
            INSIGHTS
          </p>
          <button
            type="button"
            onClick={() => onSelectTab('observability')}
            className={navItemClass(activeTab === 'observability')}
          >
            <Activity
              className={
                activeTab === 'observability'
                  ? 'h-4 w-4 text-zinc-950 shrink-0'
                  : 'h-4 w-4 text-zinc-400 shrink-0'
              }
            />
            <span className="whitespace-nowrap">Agent Activity &amp; Privacy</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('memory')}
            className={navItemClass(activeTab === 'memory')}
          >
            <Database
              className={
                activeTab === 'memory'
                  ? 'h-4 w-4 text-zinc-950 shrink-0'
                  : 'h-4 w-4 text-zinc-400 shrink-0'
              }
            />
            <span className="whitespace-nowrap">Past Cases &amp; Memory</span>
          </button>
        </div>

        {/* RESOURCES */}
        <div className="space-y-1">
          <p className="px-2 text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
            RESOURCES
          </p>
          <button
            type="button"
            onClick={() => onSelectTab('documentation')}
            className={navItemClass(activeTab === 'documentation')}
          >
            <BookOpen
              className={
                activeTab === 'documentation'
                  ? 'h-4 w-4 text-zinc-950 shrink-0'
                  : 'h-4 w-4 text-zinc-400 shrink-0'
              }
            />
            <span className="whitespace-nowrap">Documentation</span>
          </button>
        </div>
      </div>

      {/* Pinned Bottom Runtime & Model Footer Panel */}
      <div className="shrink-0 border-t border-zinc-200/80 p-3">
        <div className="space-y-2.5 rounded-xl bg-zinc-100/70 p-3">
          <div className="flex items-center justify-between gap-2">
            <span
              className={
                isLive
                  ? 'inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700'
                  : 'inline-flex items-center gap-1.5 rounded-full bg-zinc-200/70 px-2 py-0.5 text-[11px] font-medium text-zinc-700'
              }
            >
              <span
                className={
                  isLive
                    ? 'h-1.5 w-1.5 rounded-full bg-emerald-600'
                    : 'h-1.5 w-1.5 rounded-full bg-zinc-500'
                }
              />
              <span>{isLive ? 'Live Gemini' : 'Demo Mode'}</span>
            </span>

            {hasRuntimeKey && maskedKey ? (
              <span className="font-mono text-[10px] text-emerald-700">
                {maskedKey}
              </span>
            ) : null}
          </div>

          <div className="space-y-0.5 font-mono text-[11px] text-zinc-600">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">Fast:</span>
              <span className="font-medium text-zinc-900 whitespace-nowrap">
                {fastModel}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">Pro:</span>
              <span className="font-medium text-zinc-900 whitespace-nowrap">
                {proModel}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenModelsModal}
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-zinc-200/80 bg-white px-3 py-1.5 text-xs font-medium text-zinc-900 transition-colors hover:bg-zinc-50"
          >
            <KeyRound className="h-3.5 w-3.5 text-zinc-600" />
            <span>Models &amp; API Key</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
