import { Play } from 'lucide-react';
import type { ActiveTab } from '../types';

interface TopBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onRunTriage: () => void;
  isRunning: boolean;
  hasAnalysis: boolean;
  selectedAgentLabel?: string;
}

function getBreadcrumbLabel(activeTab: ActiveTab): string {
  switch (activeTab) {
    case 'home':
      return 'Home';
    case 'triage':
      return 'Payment Check';
    case 'agent':
      return 'Agents';
    case 'observability':
      return 'Agent Activity & Privacy';
    case 'memory':
      return 'Past Cases & Memory';
    case 'documentation':
      return 'Documentation';
    case 'onepager':
      return '1-Pager';
  }
}

export function TopBar({
  activeTab,
  onSelectTab,
  onRunTriage,
  isRunning,
  hasAnalysis,
  selectedAgentLabel,
}: TopBarProps) {
  const breadcrumbLabel = getBreadcrumbLabel(activeTab);
  const inDashboard = activeTab !== 'onepager';

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-zinc-200 bg-white/95 px-5 backdrop-blur flex items-center justify-between gap-4 shrink-0">
      <div className="flex items-center gap-2.5 min-w-0 text-xs">
        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
        <span className="text-zinc-400">Workspace</span>
        <span className="text-zinc-300">/</span>
        {activeTab === 'agent' && selectedAgentLabel ? (
          <>
            <span className="text-zinc-400">Agents</span>
            <span className="text-zinc-300">/</span>
            <span className="font-semibold text-zinc-950 truncate">
              {selectedAgentLabel}
            </span>
          </>
        ) : (
          <span className="font-semibold text-zinc-950 truncate">
            {breadcrumbLabel}
          </span>
        )}
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <div className="inline-flex items-center p-0.5 rounded-full border border-zinc-200 bg-zinc-50">
          <button
            type="button"
            onClick={() => onSelectTab('onepager')}
            className={
              !inDashboard
                ? 'px-3 py-1 rounded-full bg-white text-zinc-950 shadow-2xs text-xs font-semibold cursor-pointer'
                : 'px-3 py-1 rounded-full text-zinc-600 hover:text-zinc-950 text-xs font-medium cursor-pointer transition-colors'
            }
          >
            1-Pager
          </button>
          <button
            type="button"
            onClick={() => {
              if (!inDashboard) {
                onSelectTab('home');
              }
            }}
            className={
              inDashboard
                ? 'px-3 py-1 rounded-full bg-white text-zinc-950 shadow-2xs text-xs font-semibold cursor-pointer'
                : 'px-3 py-1 rounded-full text-zinc-600 hover:text-zinc-950 text-xs font-medium cursor-pointer transition-colors'
            }
          >
            Dashboard
          </button>
        </div>

        <button
          type="button"
          onClick={onRunTriage}
          disabled={isRunning}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
        >
          <Play className="w-3 h-3 fill-current" />
          <span>
            {isRunning ? 'Checking...' : hasAnalysis ? 'New Check' : 'Check Payment'}
          </span>
        </button>
      </div>
    </header>
  );
}
