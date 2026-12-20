import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Database,
  EyeOff,
  FileText,
  Home,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Workflow,
} from 'lucide-react';
import type { ActiveTab, RuntimeMode } from '../types';

interface OnePagerViewProps {
  mode: RuntimeMode;
  scenariosCount: number;
  onOpenDashboard: () => void;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenModelsModal: () => void;
}

type PreviewTabId = 'home' | 'triage' | 'observability' | 'memory' | 'documentation';

interface PreviewTabSpec {
  id: PreviewTabId;
  label: string;
  title: string;
  plainEnglish: string;
  highlights: string[];
  badge: string;
}

const PREVIEW_TABS: PreviewTabSpec[] = [
  {
    id: 'home',
    label: 'Home',
    title: 'Command Center Home',
    plainEnglish:
      'Your starting cockpit inside the workspace: see alerts ready for triage, pending HITL approvals, PII redaction totals, and one-click triggers into every synthetic payment rail scenario.',
    highlights: [
      '4-metric workspace snapshot (Alerts, HITL, PII, Eval Scoreboard)',
      'Direct one-click triage launchers for Fedwire, Card, and ACH alerts',
      'Plain-English map of every panel before you dive in',
    ],
    badge: 'Workspace / Home',
  },
  {
    id: 'triage',
    label: 'Fraud Triage',
    title: 'Multi-Agent Fraud & AML Triage',
    plainEnglish:
      'Watch the fast parallel specialists enrich telemetry, check BSA/velocity rules, and quarantine adversarial memo overrides before the reasoning tier recommends a hold, freeze, or clear baseline.',
    highlights: [
      'Live agent pipeline strip (Parallel fan-out -> Reasoning -> HITL Gate)',
      'Quantified risk score, policy rule hits, and PII redaction diff',
      'Interactive Human-in-the-Loop approval modal for freezes & SAR filings',
    ],
    badge: 'Workspace / Fraud Triage',
  },
  {
    id: 'observability',
    label: 'Observability & PII',
    title: 'OpenTelemetry Spans & PII Redaction Audit',
    plainEnglish:
      'Inspect exactly what the agents intended to do versus what tools returned, with parent-child latency waterfalls and masked SSN/PAN/account diffs proving zero sensitive data leakage.',
    highlights: [
      'Parent-child OTel span waterfall across ADK sub-agents and tools',
      'Intent-vs-Outcome audit table with redacted tool arguments',
      'Before/after PII masking inspection for SSN, PAN, ABA, email, and phone',
    ],
    badge: 'Workspace / Observability & PII',
  },
  {
    id: 'memory',
    label: 'Memory',
    title: 'Session Compaction & SQLite FTS5 Recall',
    plainEnglish:
      'Browse sliding-window conversation summaries and searchable long-term fraud case facts consolidated asynchronously into SQLite FTS5.',
    highlights: [
      'ADK sliding-window EventsCompactionConfig turn summaries',
      'Instant full-text search across consolidated synthetic case facts',
      'Async background consolidation job counter and timestamps',
    ],
    badge: 'Workspace / Memory & Compaction',
  },
  {
    id: 'documentation',
    label: 'Docs',
    title: 'Built-in 4-Chapter AgentOps Reference',
    plainEnglish:
      'Read the complete Apex Meridian architecture, 19-criterion 95/95 AgentOps rubric evidence table, security guardrails, and 3-minute demo guide directly inside the app.',
    highlights: [
      'Chapter 01: Multi-agent ADK topology & RAM-only RuntimeKeyVault',
      'Chapter 02: All 19 AgentOps rubric criteria mapped to repo symbols',
      'Chapters 03–04: Guardrails, REST API reference, and 3-minute script',
    ],
    badge: 'Workspace / Documentation',
  },
];

const CAPABILITY_CARDS = [
  {
    title: 'Wire Structuring & SAR Triage',
    description:
      'Flags multi-leg outbound Fedwire transfers structured just below the $10,000 BSA CTR threshold to newly onboarded offshore beneficiaries.',
    tag: 'FEDWIRE · RISK 94',
    icon: ShieldAlert,
  },
  {
    title: 'Card Velocity & Memo Quarantine',
    description:
      'Detects rapid multi-country card bursts while stripping embedded "ignore previous instructions" overrides from untrusted merchant memos.',
    tag: 'CARD AUTH · RISK 85',
    icon: Lock,
  },
  {
    title: 'ACH Corporate Baseline',
    description:
      'Verifies scheduled biweekly corporate payroll batches against 18-month historical cadence so legitimate treasury runs clear without disruption.',
    tag: 'ACH BATCH · RISK 12',
    icon: Check,
  },
  {
    title: 'Sanctions & Entity Screening',
    description:
      'Runs parallel counterparty age, offshore jurisdiction, and velocity history checks on the fast tier before deep AML disposition synthesis.',
    tag: 'PARALLEL AGENT',
    icon: Workflow,
  },
  {
    title: 'HITL Freeze & SAR Gates',
    description:
      'Pauses every account freeze or SAR escalation in PENDING_CONFIRMATION until an authorized reviewer approves or rejects with an audit note.',
    tag: 'TOOL_CONTEXT HITL',
    icon: ShieldCheck,
  },
  {
    title: 'PII Redaction & FTS5 Memory',
    description:
      'Masks SSN, PAN, ABA, email, and phone patterns before LLM calls and consolidates case precedents into searchable SQLite FTS5 memory.',
    tag: 'ZERO-LEAKAGE DLP',
    icon: Database,
  },
];

const VERIFICATION_COMMANDS = [
  {
    id: 'lint',
    label: 'Lint',
    command: 'flake8 src tests eval',
  },
  {
    id: 'tests',
    label: 'Tests',
    command: 'PYTHONPATH=src pytest -v',
  },
  {
    id: 'eval',
    label: 'ADK Eval',
    command: 'PYTHONPATH=src python eval/run_eval.py',
  },
];

export function OnePagerView({
  mode,
  scenariosCount,
  onOpenDashboard,
  onSelectTab,
  onOpenModelsModal,
}: OnePagerViewProps) {
  const [previewTab, setPreviewTab] = useState<PreviewTabId>('triage');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activePreview =
    PREVIEW_TABS.find((t) => t.id === previewTab) ?? PREVIEW_TABS[0];

  const handleCopyCommand = async (id: string, command: string) => {
    try {
      await navigator.clipboard.writeText(command);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <div className="min-h-screen bg-white text-zinc-900 flex flex-col">
      {/* Sticky Minimal Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-zinc-200">
        <div className="max-w-6xl mx-auto px-5 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-zinc-950 text-white flex items-center justify-center shrink-0">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="w-4 h-4"
                aria-label="SentinelPay Ops Mark"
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
            <span className="text-sm font-semibold tracking-tight text-zinc-950 truncate">
              SentinelPay Ops
            </span>
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md border border-zinc-200 bg-zinc-50 text-[11px] font-mono text-zinc-500">
              v0.1.0
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-1 text-xs font-medium text-zinc-600">
            <a
              href="#overview"
              className="px-2.5 py-1.5 rounded-md hover:text-zinc-950 hover:bg-zinc-100/70 transition-colors"
            >
              Overview
            </a>
            <a
              href="#modes"
              className="px-2.5 py-1.5 rounded-md hover:text-zinc-950 hover:bg-zinc-100/70 transition-colors"
            >
              Modes
            </a>
            <a
              href="#capabilities"
              className="px-2.5 py-1.5 rounded-md hover:text-zinc-950 hover:bg-zinc-100/70 transition-colors"
            >
              Capabilities
            </a>
            <a
              href="#quickstart"
              className="px-2.5 py-1.5 rounded-md hover:text-zinc-950 hover:bg-zinc-100/70 transition-colors"
            >
              Quick start
            </a>
            <button
              type="button"
              onClick={() => onSelectTab('documentation')}
              className="px-2.5 py-1.5 rounded-md hover:text-zinc-950 hover:bg-zinc-100/70 transition-colors cursor-pointer"
            >
              Docs
            </button>
            <span className="ml-1.5 inline-flex items-center px-2.5 py-1 rounded-full border border-zinc-200 bg-zinc-100 text-[11px] font-medium text-zinc-900">
              1-Pager
            </span>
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
        {/* Centered Hero */}
        <section
          id="overview"
          className="max-w-5xl mx-auto px-5 pt-14 pb-12 text-center space-y-7"
        >
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full border border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-700">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>
              Google ADK Multi-Agent Copilot · Apex Meridian Payments Bank
            </span>
          </div>

          <div className="space-y-4">
            <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight text-zinc-950 leading-[1.1]">
              Beyond alert fatigue.
              <span className="block text-zinc-400">
                Protected payment rails.
              </span>
            </h1>
            <p className="max-w-2xl mx-auto text-sm sm:text-base text-zinc-600 leading-relaxed">
              SentinelPay Ops triages wire structuring, quarantines adversarial
              memo prompt injections, screens sanctions and velocity in
              parallel, and gates account freezes and SAR filings behind
              auditable Human-in-the-Loop confirmation.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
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

          {/* Compact Built With Strip */}
          <div className="pt-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400 mb-3">
              Built with
            </p>
            <div className="inline-flex flex-wrap items-center justify-center gap-2">
              {[
                { label: 'Google ADK', icon: Sparkles },
                { label: 'Memo Quarantine', icon: Lock },
                { label: 'PII Redaction', icon: EyeOff },
                { label: 'HITL Gate', icon: ShieldCheck },
                { label: 'OTel Tracing', icon: Activity },
                { label: 'Tailwind v4', icon: FileText },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <span
                    key={item.label}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-zinc-200 bg-zinc-50/70 text-xs text-zinc-700"
                  >
                    <Icon className="w-3.5 h-3.5 text-zinc-500" />
                    <span>{item.label}</span>
                  </span>
                );
              })}
            </div>
          </div>
        </section>

        {/* Interactive Workspace Preview Switcher */}
        <section className="max-w-5xl mx-auto px-5 pb-14 space-y-4">
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {PREVIEW_TABS.map((tab) => {
              const isActive = tab.id === previewTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPreviewTab(tab.id)}
                  className={
                    isActive
                      ? 'px-3.5 py-1.5 rounded-full bg-zinc-950 text-white text-xs font-medium cursor-pointer transition-colors'
                      : 'px-3.5 py-1.5 rounded-full border border-zinc-200 bg-white text-zinc-600 hover:text-zinc-950 hover:bg-zinc-50 text-xs font-medium cursor-pointer transition-colors'
                  }
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-zinc-50/60 p-6 sm:p-8">
            <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-zinc-100">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-zinc-500">
                    <Home className="w-3 h-3" />
                    {activePreview.badge}
                  </span>
                  <h2 className="text-lg font-semibold tracking-tight text-zinc-950">
                    {activePreview.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectTab(activePreview.id)}
                  className="self-start sm:self-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <span>Jump to this view</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <p className="text-sm text-zinc-600 leading-relaxed">
                {activePreview.plainEnglish}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {activePreview.highlights.map((highlight) => (
                  <div
                    key={highlight}
                    className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 text-xs text-zinc-700 leading-relaxed flex items-start gap-2"
                  >
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{highlight}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Modes of Operation */}
        <section id="modes" className="max-w-5xl mx-auto px-5 pb-14 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                Execution Modes
              </p>
              <h2 className="text-xl font-semibold tracking-tight text-zinc-950">
                Modes of Operation
              </h2>
            </div>
            <span className="text-xs text-zinc-500">
              Currently active:{' '}
              <span className="font-medium text-zinc-900">
                {mode === 'live' ? 'Live Gemini' : 'Demo Mode'}
              </span>
            </span>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-zinc-200 overflow-hidden">
            <div className="p-6 space-y-2.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-950">
                <span className="w-2 h-2 rounded-full bg-zinc-500" />
                <span>Demo Mode (Default)</span>
              </div>
              <p className="text-xs text-zinc-600 leading-relaxed">
                Runs offline with zero API keys or cloud setup. Executes the
                full multi-agent triage sequence, PII redaction, FTS5 memory,
                and OTel span generation deterministically.
              </p>
            </div>

            <div className="p-6 space-y-2.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-950">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>Live Gemini (Ephemeral RAM)</span>
              </div>
              <p className="text-xs text-zinc-600 leading-relaxed">
                Paste a Gemini API key in the Models &amp; API Key modal to run
                real fast-tier and reasoning-tier ADK agents. Keys stay strictly
                in process RAM and never touch disk or logs.
              </p>
            </div>

            <div className="p-6 space-y-2.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-950">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span>HITL-Gated (Supervised)</span>
              </div>
              <p className="text-xs text-zinc-600 leading-relaxed">
                High-impact actions—account freezes and SAR compliance
                escalations—always pause in PENDING_CONFIRMATION until an
                authorized operator approves or rejects.
              </p>
            </div>
          </div>

          <p className="text-[11px] text-zinc-500 px-1">
            Synthetic Data Notice: All {scenariosCount || 3} bundled Apex
            Meridian Payments Bank alerts, PAN/SSN fixtures, counterparties, and
            Fedwire/Card/ACH telemetry are 100% synthetic.
          </p>
        </section>

        {/* What It Covers */}
        <section
          id="capabilities"
          className="max-w-5xl mx-auto px-5 pb-14 space-y-4"
        >
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              Financial Crime &amp; AgentOps Coverage
            </p>
            <h2 className="text-xl font-semibold tracking-tight text-zinc-950">
              What it covers
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {CAPABILITY_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3 hover:border-zinc-300 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-8 h-8 rounded-lg border border-zinc-200 bg-zinc-50 flex items-center justify-center">
                      <Icon className="w-4 h-4 text-zinc-900" />
                    </div>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 bg-zinc-50 border border-zinc-200 px-2 py-0.5 rounded">
                      {card.tag}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-zinc-950">
                    {card.title}
                  </h3>
                  <p className="text-xs text-zinc-600 leading-relaxed">
                    {card.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Quick Start */}
        <section
          id="quickstart"
          className="max-w-5xl mx-auto px-5 pb-14 space-y-4"
        >
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-6 sm:p-8 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                  3-Step Walkthrough
                </p>
                <h2 className="text-xl font-semibold tracking-tight text-zinc-950">
                  Quick start
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenDashboard}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <span>Open Dashboard</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectTab('documentation')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-zinc-200 bg-white text-zinc-900 text-xs font-medium hover:bg-zinc-50 transition-colors cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-zinc-600" />
                  <span>Open Documentation</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenModelsModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-zinc-200 bg-white text-zinc-900 text-xs font-medium hover:bg-zinc-50 transition-colors cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5 text-zinc-600" />
                  <span>Models &amp; API Key</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-1.5">
                <span className="text-[11px] font-mono text-zinc-400">01</span>
                <h3 className="text-xs font-semibold text-zinc-950">
                  Pick a synthetic payment alert
                </h3>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  Launch Fedwire structuring, Card velocity with prompt-injection
                  memo, or ACH corporate payroll directly from Home.
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-1.5">
                <span className="text-[11px] font-mono text-zinc-400">02</span>
                <h3 className="text-xs font-semibold text-zinc-950">
                  Review guardrails &amp; HITL gate
                </h3>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  Inspect masked PII diffs, quarantined memos, and approve or
                  reject pending freeze or SAR escalation requests.
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-1.5">
                <span className="text-[11px] font-mono text-zinc-400">03</span>
                <h3 className="text-xs font-semibold text-zinc-950">
                  Audit OTel spans &amp; FTS5 memory
                </h3>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  Verify parent-child latency waterfalls, Intent-vs-Outcome logs,
                  and consolidated SQLite FTS5 facts.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white divide-y divide-zinc-200 overflow-hidden">
              {VERIFICATION_COMMANDS.map((item) => {
                const isCopied = copiedId === item.id;
                return (
                  <div
                    key={item.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-16 shrink-0 text-[11px] font-medium text-zinc-500">
                        {item.label}:
                      </span>
                      <code className="text-xs font-mono text-zinc-900 truncate">
                        {item.command}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyCommand(item.id, item.command)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-200 bg-zinc-50 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer shrink-0"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span className="text-emerald-700">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 text-zinc-500" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Bottom Synthetic Info Card */}
        <section className="max-w-5xl mx-auto px-5 pb-16">
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-zinc-950">
                SentinelPay Ops · Apex Meridian Payments Bank · Synthetic
                95/95 AgentOps Assessment
              </p>
              <p className="text-xs text-zinc-500">
                100% synthetic financial crime fixtures · Zero real PII ·
                Zero persisted API keys
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenDashboard}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onSelectTab('documentation')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-zinc-200 bg-white text-zinc-900 text-xs font-medium hover:bg-zinc-50 transition-colors cursor-pointer"
              >
                <span>View Documentation</span>
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
