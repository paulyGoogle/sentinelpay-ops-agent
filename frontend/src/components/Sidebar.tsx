import {
  Activity,
  BookOpen,
  Database,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { ActiveTab, ScenarioItem } from '../types';

interface SidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  scenarios: ScenarioItem[];
  selectedScenarioId: string | null;
  onSelectScenario: (scenarioId: string) => void;
  scenariosLoading: boolean;
}

function getSeverityBadgeClass(severity: string): string {
  const normalized = severity.toUpperCase();
  if (normalized === 'CRITICAL' || normalized === 'HIGH') {
    return 'border-red-200 bg-red-50 text-red-800';
  }
  if (normalized === 'MEDIUM' || normalized === 'ELEVATED') {
    return 'border-amber-200 bg-amber-50 text-amber-800';
  }
  return 'border-neutral-200 bg-white text-neutral-600';
}

export function Sidebar({
  activeTab,
  onSelectTab,
  scenarios,
  selectedScenarioId,
  onSelectScenario,
  scenariosLoading,
}: SidebarProps) {
  const navItems: {
    id: ActiveTab;
    label: string;
    icon: typeof ShieldAlert;
  }[] = [
    { id: 'triage', label: 'Fraud Alert Triage', icon: ShieldAlert },
    { id: 'observability', label: 'Observability & PII', icon: Activity },
    { id: 'memory', label: 'Memory & Compaction', icon: Database },
    { id: 'documentation', label: 'Documentation', icon: BookOpen },
  ];

  return (
    <aside className="w-72 shrink-0 bg-stone-50 border-r border-neutral-200 flex flex-col justify-between min-h-0">
      <div className="p-4 space-y-6 overflow-y-auto">
        <div>
          <p className="px-2 mb-2 text-[11px] font-medium uppercase tracking-wider text-neutral-400">
            Workspace
          </p>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={
                    isActive
                      ? 'w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-white border border-neutral-200 text-xs font-medium text-neutral-950 shadow-2xs cursor-pointer text-left'
                      : 'w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg border border-transparent text-xs font-medium text-neutral-600 hover:text-neutral-950 hover:bg-neutral-100/70 transition-colors cursor-pointer text-left'
                  }
                >
                  <Icon
                    className={
                      isActive
                        ? 'w-4 h-4 text-neutral-950 shrink-0'
                        : 'w-4 h-4 text-neutral-500 shrink-0'
                    }
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div>
          <div className="px-2 mb-2 flex items-center justify-between">
            <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
              Fraud Alert Queue
            </p>
            <span className="text-[11px] font-mono text-neutral-400">
              {scenarios.length}
            </span>
          </div>

          {scenariosLoading ? (
            <div className="space-y-2 px-1">
              <div className="h-16 rounded-lg border border-neutral-200 bg-white animate-pulse" />
              <div className="h-16 rounded-lg border border-neutral-200 bg-white animate-pulse" />
              <div className="h-16 rounded-lg border border-neutral-200 bg-white animate-pulse" />
            </div>
          ) : scenarios.length === 0 ? (
            <div className="px-3 py-4 rounded-lg border border-neutral-200 bg-white text-xs text-neutral-500">
              No scenarios loaded from backend.
            </div>
          ) : (
            <div className="space-y-2">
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
                        ? 'w-full text-left p-3 rounded-lg bg-white border border-neutral-950 transition-colors cursor-pointer'
                        : 'w-full text-left p-3 rounded-lg bg-white/70 border border-neutral-200 hover:bg-white hover:border-neutral-300 transition-colors cursor-pointer'
                    }
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] font-mono text-neutral-500 truncate">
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
                    <p className="text-xs font-semibold text-neutral-950 leading-snug mb-1">
                      {scenario.title}
                    </p>
                    <p className="text-[11px] text-neutral-500 line-clamp-2 leading-relaxed">
                      {scenario.summary}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="p-4 border-t border-neutral-200 bg-stone-50 space-y-2">
        <div className="flex items-center justify-between px-3 py-2 rounded-lg border border-neutral-200 bg-white">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-neutral-950" />
            <span className="text-xs font-semibold text-neutral-950 tracking-tight">
              95/95 AgentOps
            </span>
          </div>
          <span className="text-[11px] font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
            VERIFIED
          </span>
        </div>
        <p className="text-[11px] text-neutral-500 px-1 leading-relaxed">
          Zero-leakage PII hooks · OTel intent/outcome · HITL confirmation gate
        </p>
      </div>
    </aside>
  );
}
