import {
  Activity,
  BookOpen,
  Database,
  FileText,
  Home,
  KeyRound,
  ShieldAlert,
} from 'lucide-react';
import type { ActiveTab, RuntimeMode, ScenarioItem } from '../types';

interface SidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  scenarios: ScenarioItem[];
  selectedScenarioId: string | null;
  onSelectScenario: (scenarioId: string) => void;
  scenariosLoading: boolean;
  mode: RuntimeMode;
  fastModel: string;
  proModel: string;
  hasRuntimeKey: boolean;
  maskedKey: string | null;
  onOpenModelsModal: () => void;
}

function getSeverityBadgeClass(severity: string): string {
  const normalized = severity.toUpperCase();
  if (normalized === 'CRITICAL' || normalized === 'HIGH') {
    return 'border-red-200 bg-red-50 text-red-800';
  }
  if (normalized === 'MEDIUM' || normalized === 'ELEVATED') {
    return 'border-amber-200 bg-amber-50 text-amber-800';
  }
  return 'border-zinc-200 bg-white text-zinc-600';
}

function NavButton({
  label,
  icon: Icon,
  isActive,
  onClick,
}: {
  label: string;
  icon: typeof Home;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        isActive
          ? 'w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-white border border-zinc-200 text-xs font-medium text-zinc-950 shadow-2xs cursor-pointer text-left'
          : 'w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg border border-transparent text-xs font-medium text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100/70 transition-colors cursor-pointer text-left'
      }
    >
      <Icon
        className={
          isActive
            ? 'w-4 h-4 text-zinc-950 shrink-0'
            : 'w-4 h-4 text-zinc-500 shrink-0'
        }
      />
      <span>{label}</span>
    </button>
  );
}

export function Sidebar({
  activeTab,
  onSelectTab,
  scenarios,
  selectedScenarioId,
  onSelectScenario,
  scenariosLoading,
  mode,
  fastModel,
  proModel,
  hasRuntimeKey,
  maskedKey,
  onOpenModelsModal,
}: SidebarProps) {
  const isLive = mode === 'live';

  return (
    <aside className="w-72 shrink-0 bg-stone-50 border-r border-zinc-200 flex flex-col justify-between min-h-0">
      <div className="p-4 space-y-5 overflow-y-auto">
        {/* Top App Mark + Home */}
        <div className="space-y-3">
          <div className="flex items-center gap-2.5 px-1">
            <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-zinc-950 text-white shrink-0">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="w-4 h-4"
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
            <div className="min-w-0">
              <p className="text-sm font-semibold tracking-tight text-zinc-950 truncate">
                SentinelPay Ops
              </p>
              <p className="text-[11px] font-mono text-zinc-400">
                ADK v2.17.1
              </p>
            </div>
          </div>

          <NavButton
            label="Home"
            icon={Home}
            isActive={activeTab === 'home'}
            onClick={() => onSelectTab('home')}
          />
        </div>

        {/* OPERATIONS group */}
        <div className="space-y-2">
          <div className="px-2 flex items-center justify-between">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              OPERATIONS
            </p>
            <span className="text-[11px] font-mono text-zinc-400">
              {scenarios.length}
            </span>
          </div>

          <NavButton
            label="Fraud Triage"
            icon={ShieldAlert}
            isActive={activeTab === 'triage'}
            onClick={() => onSelectTab('triage')}
          />

          {scenariosLoading ? (
            <div className="space-y-2 px-1 pt-1">
              <div className="h-14 rounded-lg border border-zinc-200 bg-white animate-pulse" />
              <div className="h-14 rounded-lg border border-zinc-200 bg-white animate-pulse" />
              <div className="h-14 rounded-lg border border-zinc-200 bg-white animate-pulse" />
            </div>
          ) : scenarios.length === 0 ? (
            <div className="px-3 py-3 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-500">
              No synthetic alerts loaded.
            </div>
          ) : (
            <div className="space-y-1.5 pt-1">
              {scenarios.map((scenario) => {
                const isSelected = scenario.id === selectedScenarioId;
                return (
                  <button
                    key={scenario.id}
                    type="button"
                    onClick={() => {
                      onSelectScenario(scenario.id);
                      if (activeTab !== 'triage') {
                        onSelectTab('triage');
                      }
                    }}
                    className={
                      isSelected
                        ? 'w-full text-left p-2.5 rounded-lg bg-white border border-zinc-950 transition-colors cursor-pointer'
                        : 'w-full text-left p-2.5 rounded-lg bg-white/70 border border-zinc-200 hover:bg-white hover:border-zinc-300 transition-colors cursor-pointer'
                    }
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[10px] font-mono text-zinc-500 truncate">
                        {scenario.category}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-medium border ${getSeverityBadgeClass(
                          scenario.severity,
                        )}`}
                      >
                        {scenario.severity.toUpperCase()}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-zinc-950 leading-snug">
                      {scenario.title}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* OBSERVABILITY & MEMORY group */}
        <div className="space-y-1">
          <p className="px-2 mb-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            OBSERVABILITY &amp; MEMORY
          </p>
          <NavButton
            label="Observability & PII"
            icon={Activity}
            isActive={activeTab === 'observability'}
            onClick={() => onSelectTab('observability')}
          />
          <NavButton
            label="Memory & Compaction"
            icon={Database}
            isActive={activeTab === 'memory'}
            onClick={() => onSelectTab('memory')}
          />
        </div>

        {/* RESOURCES group */}
        <div className="space-y-1">
          <p className="px-2 mb-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            RESOURCES
          </p>
          <NavButton
            label="1-Pager Overview"
            icon={FileText}
            isActive={activeTab === 'onepager'}
            onClick={() => onSelectTab('onepager')}
          />
          <NavButton
            label="Documentation"
            icon={BookOpen}
            isActive={activeTab === 'documentation'}
            onClick={() => onSelectTab('documentation')}
          />
        </div>
      </div>

      {/* Pinned Bottom Runtime & Model Footer Panel */}
      <div className="border-t border-zinc-200 p-3 space-y-2 bg-stone-50">
        <div className="rounded-lg border border-zinc-200 bg-white p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span
              className={
                isLive
                  ? 'inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800'
                  : 'inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700'
              }
            >
              <span
                className={
                  isLive
                    ? 'w-1.5 h-1.5 rounded-full bg-emerald-600'
                    : 'w-1.5 h-1.5 rounded-full bg-zinc-400'
                }
              />
              <span>{isLive ? 'Live Gemini' : 'Demo Mode'}</span>
            </span>
            {hasRuntimeKey && maskedKey ? (
              <span className="text-[11px] font-mono text-emerald-700">
                {maskedKey}
              </span>
            ) : (
              <span className="text-[10px] font-mono text-zinc-400">
                95/95 AgentOps
              </span>
            )}
          </div>

          <div className="space-y-0.5 font-mono text-[11px] text-zinc-600 border-t border-zinc-100 pt-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">Fast:</span>
              <span className="text-zinc-900 truncate">{fastModel}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">Pro:</span>
              <span className="text-zinc-900 truncate">{proModel}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenModelsModal}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-900 hover:bg-zinc-50 hover:border-zinc-300 transition-colors cursor-pointer"
        >
          <KeyRound className="w-3.5 h-3.5 text-zinc-600" />
          <span>Models &amp; API Key</span>
        </button>
      </div>
    </aside>
  );
}
