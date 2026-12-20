import { BookOpen, KeyRound } from 'lucide-react';
import type { ActiveTab, RuntimeMode } from '../types';

interface TopBarProps {
  mode: RuntimeMode;
  fastModel: string;
  proModel: string;
  hasRuntimeKey: boolean;
  maskedKey: string | null;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenModelsModal: () => void;
}

export function TopBar({
  mode,
  fastModel,
  proModel,
  hasRuntimeKey,
  maskedKey,
  activeTab,
  onSelectTab,
  onOpenModelsModal,
}: TopBarProps) {
  const isLive = mode === 'live';

  return (
    <header className="h-14 border-b border-neutral-200 bg-white px-5 flex items-center justify-between shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center justify-center w-8 h-8 rounded-lg border border-neutral-200 bg-stone-50 shrink-0">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="w-5 h-5 text-neutral-950"
            aria-label="SentinelPay Ops Logo"
          >
            <polygon
              points="12,2 20.66,7 20.66,17 12,22 3.34,17 3.34,7"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <polyline
              points="6.5,12.5 9.5,12.5 11,9 13,15 14.5,12.5 17.5,12.5"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <div className="flex items-baseline gap-2.5 min-w-0">
          <span className="text-sm font-semibold tracking-tight text-neutral-950 truncate">
            SentinelPay Ops
          </span>
          <span className="hidden sm:inline text-xs text-neutral-400 font-mono">
            ADK v2.17.1
          </span>
        </div>

        <span
          className={
            isLive
              ? 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border border-neutral-200 bg-stone-50 text-neutral-700'
          }
        >
          <span
            className={
              isLive
                ? 'w-1.5 h-1.5 rounded-full bg-emerald-600'
                : 'w-1.5 h-1.5 rounded-full bg-neutral-400'
            }
          />
          {isLive ? 'Live Gemini' : 'Demo Mode'}
        </span>
      </div>

      <div className="flex items-center gap-3">
        <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-full border border-neutral-200 bg-stone-50 text-xs font-mono text-neutral-700">
          <span className="text-neutral-400">Fast</span>
          <span className="text-neutral-900 font-medium">{fastModel}</span>
          <span className="text-neutral-300">·</span>
          <span className="text-neutral-400">Pro</span>
          <span className="text-neutral-900 font-medium">{proModel}</span>
          {hasRuntimeKey && maskedKey ? (
            <>
              <span className="text-neutral-300">·</span>
              <span className="text-emerald-700">{maskedKey}</span>
            </>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => onSelectTab('documentation')}
          className={
            activeTab === 'documentation'
              ? 'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-neutral-950 bg-neutral-950 text-xs font-medium text-white transition-colors cursor-pointer'
              : 'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-neutral-200 bg-white text-xs font-medium text-neutral-900 hover:bg-neutral-50 hover:border-neutral-300 transition-colors cursor-pointer'
          }
        >
          <BookOpen
            className={
              activeTab === 'documentation'
                ? 'w-3.5 h-3.5 text-white'
                : 'w-3.5 h-3.5 text-neutral-600'
            }
          />
          <span>Documentation</span>
        </button>

        <button
          type="button"
          onClick={onOpenModelsModal}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-neutral-200 bg-white text-xs font-medium text-neutral-900 hover:bg-neutral-50 hover:border-neutral-300 transition-colors cursor-pointer"
        >
          <KeyRound className="w-3.5 h-3.5 text-neutral-600" />
          <span>Models &amp; API Key</span>
        </button>
      </div>
    </header>
  );
}
