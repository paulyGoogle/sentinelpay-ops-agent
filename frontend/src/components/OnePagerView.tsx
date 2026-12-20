import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  Database,
  EyeOff,
  Layers,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Workflow,
} from 'lucide-react';
import type { ActiveTab, RuntimeMode } from '../types';
import { AgentFlowDiagram } from './AgentFlowDiagram';

interface OnePagerViewProps {
  mode: RuntimeMode;
  onOpenDashboard: () => void;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenModelsModal: () => void;
}

const BUILT_WITH = [
  { label: 'Google ADK', icon: Sparkles },
  { label: 'Note Safety', icon: Lock },
  { label: 'Data Masking', icon: EyeOff },
  { label: 'Human Approval', icon: ShieldCheck },
  { label: '5-Agent Team', icon: Layers },
];

const CAPABILITIES = [
  { title: 'Spot suspicious wires', description: 'Flags split transfers just under reporting limits and unusual payout patterns.', icon: ShieldAlert },
  { title: 'Stop hidden note tricks', description: 'Catches attackers sneaking fake instructions into payment notes.', icon: Lock },
  { title: 'Clear normal payroll', description: 'Quickly approves routine company payroll so real business keeps moving.', icon: Check },
  { title: 'Check spending & watchlists', description: 'Screens who receives the money and catches sudden overseas spending bursts.', icon: Workflow },
  { title: 'Human approval to freeze', description: 'Pauses before freezing any account or filing a suspicious activity report.', icon: ShieldCheck },
  { title: 'Protect private data', description: 'Masks card numbers, SSNs, and bank accounts before AI or logs see them.', icon: Database },
];

export function OnePagerView({
  mode,
  onOpenDashboard,
  onSelectTab,
  onOpenModelsModal,
}: OnePagerViewProps) {
  return (
    <div className="min-h-screen bg-white text-zinc-900 flex flex-col">
      <header className="sticky top-0 z-30 h-14 border-b border-zinc-200 bg-white/95 backdrop-blur">
        <div className="max-w-5xl mx-auto px-5 h-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-zinc-950 text-white flex items-center justify-center shrink-0">
              <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-label="SentinelPay Ops Mark">
                <polygon points="12,2 20.66,7 20.66,17 12,22 3.34,17 3.34,7" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                <polyline points="6.5,12.5 9.5,12.5 11,9 13,15 14.5,12.5 17.5,12.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <span className="text-sm font-semibold tracking-tight text-zinc-950 truncate">SentinelPay Ops</span>
            <span className="hidden sm:inline-flex px-2 py-0.5 rounded-md bg-zinc-100 text-[11px] font-mono text-zinc-600">v0.1.0</span>
          </div>

          <nav className="hidden md:flex items-center gap-1 text-xs font-medium text-zinc-600">
            <a href="#modes" className="px-2.5 py-1.5 rounded-md hover:text-zinc-950 hover:bg-zinc-100/70 transition-colors">Modes</a>
            <a href="#capabilities" className="px-2.5 py-1.5 rounded-md hover:text-zinc-950 hover:bg-zinc-100/70 transition-colors">Capabilities</a>
            <button type="button" onClick={() => onSelectTab('documentation')} className="px-2.5 py-1.5 rounded-md hover:text-zinc-950 hover:bg-zinc-100/70 transition-colors cursor-pointer">Docs</button>
            <span className="ml-1.5 inline-flex items-center px-2.5 py-0.5 rounded-full bg-zinc-100 text-[11px] font-medium text-zinc-900">1-Pager</span>
          </nav>

          <button
            type="button"
            onClick={onOpenDashboard}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            <span>Open Dashboard</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      <main className="flex-1">
        <section className="max-w-4xl mx-auto px-5 py-16 sm:py-20 text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-zinc-100 text-xs font-medium text-zinc-700">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Apex Meridian Payments Bank · Google ADK</span>
          </div>

          <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight text-zinc-950 leading-[1.1]">
            Catch risky payments fast.
            <span className="block text-zinc-400">Keep humans in control.</span>
          </h1>

          <p className="max-w-xl mx-auto text-sm sm:text-base text-zinc-600 leading-relaxed">
            Reviews flagged bank transfers for fraud or suspicious activity, blocks hidden tricks in payment notes, and waits for human approval before freezing any account.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenDashboard}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <span>Open Dashboard</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('documentation')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-zinc-200 bg-white text-zinc-900 text-xs font-medium hover:bg-zinc-50 hover:border-zinc-300 transition-colors cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-zinc-600" />
              <span>Read Docs</span>
            </button>
          </div>

          <div className="pt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-zinc-500">
            {BUILT_WITH.map((item, idx) => {
              const Icon = item.icon;
              return (
                <span key={item.label} className="inline-flex items-center gap-1.5">
                  {idx > 0 ? <span className="text-zinc-300 mr-2.5">·</span> : null}
                  <Icon className="w-3.5 h-3.5 text-zinc-400" />
                  <span>{item.label}</span>
                </span>
              );
            })}
          </div>
        </section>

        <section id="modes" className="max-w-5xl mx-auto px-5 pb-14 space-y-4">
          <h2 className="text-xl font-semibold tracking-tight text-zinc-950">
            Start in Demo Mode. Go Live anytime.
          </h2>
          <div className="rounded-2xl border border-zinc-200 bg-white grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-zinc-200 overflow-hidden">
            <div className="p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-zinc-950">Demo Mode</h3>
                  <span className="text-[11px] font-mono text-zinc-400">Default</span>
                </div>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  Review realistic payment-fraud alerts offline right away — no API key needed.
                </p>
              </div>
              <span className="text-[11px] font-mono text-zinc-500">
                {mode === 'demo' ? 'Offline · ready now (Active)' : 'Offline · ready now'}
              </span>
            </div>

            <div className="p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-zinc-950">Live Gemini</h3>
                  <span className="text-[11px] font-mono text-zinc-400">Your API Key</span>
                </div>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  Paste a Gemini key in memory to run live AI — cleared the moment you wipe or restart.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenModelsModal}
                className="self-start text-[11px] font-mono text-zinc-700 hover:text-zinc-950 underline underline-offset-4 cursor-pointer"
              >
                {mode === 'live' ? 'Memory-only · never saved (Active)' : 'Memory-only · never saved →'}
              </button>
            </div>

            <div className="p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-zinc-950">Human Approval</h3>
                  <span className="text-[11px] font-mono text-zinc-400">Always On</span>
                </div>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  Never freezes an account or files a fraud report until a real person clicks Approve.
                </p>
              </div>
              <span className="text-[11px] font-mono text-zinc-500">Human-approved · full audit log</span>
            </div>
          </div>
        </section>

        <section className="w-full px-6 lg:px-10 pb-14 space-y-4">
          <div className="mx-auto w-full max-w-5xl space-y-1">
            <h2 className="text-xl font-semibold tracking-tight text-zinc-950">
              How the 5-Agent Team Flows
            </h2>
            <p className="text-xs text-zinc-500">
              Fast intake and parallel checks feed a reasoning Fraud Lead, with mandatory human approval before any high-risk action runs.
            </p>
          </div>
          <AgentFlowDiagram variant="architecture" />
        </section>

        <section id="capabilities" className="max-w-5xl mx-auto px-5 pb-14 space-y-4">
          <h2 className="text-xl font-semibold tracking-tight text-zinc-950">What it covers.</h2>
          <div className="rounded-2xl border border-zinc-200 bg-zinc-200 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-px overflow-hidden">
            {CAPABILITIES.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="bg-white p-5 space-y-2.5">
                  <div className="w-8 h-8 rounded-lg bg-zinc-100 flex items-center justify-center">
                    <Icon className="w-4 h-4 text-zinc-900" />
                  </div>
                  <h3 className="text-sm font-semibold text-zinc-950">{item.title}</h3>
                  <p className="text-xs text-zinc-600 leading-relaxed">{item.description}</p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="max-w-5xl mx-auto px-5 pb-16">
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-full bg-zinc-950 text-white flex items-center justify-center font-semibold text-sm shrink-0">
                PK
              </div>
              <div className="space-y-1">
                <p className="text-xs text-zinc-400">Created by</p>
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-base font-semibold text-zinc-950">Paul Kamau</span>
                  <span className="text-sm text-zinc-400 font-mono">@paulyGoogle</span>
                </div>
                <p className="text-xs text-zinc-500">Technical Account Manager · FSI AgentOps Portfolio</p>
                <p className="text-xs text-zinc-600 pt-1">
                  Built for the AI in 5 Days Assessment — 100% synthetic FSI sandbox, ready to explore in Demo or Live mode.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onOpenDashboard}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <a
                href="https://github.com/paulyGoogle/sentinelpay-ops-agent"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-zinc-200 bg-white text-zinc-900 text-xs font-medium hover:bg-zinc-50 hover:border-zinc-300 transition-colors"
              >
                <span>GitHub Repo</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-zinc-500" />
              </a>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
