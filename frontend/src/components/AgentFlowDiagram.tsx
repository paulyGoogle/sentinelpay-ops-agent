import {
  ArrowDown,
  ArrowRight,
  Brain,
  Database,
  EyeOff,
  FileWarning,
  History,
  Layers,
  Radar,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Wrench,
} from 'lucide-react';

export interface AgentFlowDiagramProps {
  variant?: 'architecture' | 'walkthrough';
}

function FlowConnector() {
  return (
    <div className="flex items-center justify-center text-zinc-300 shrink-0 py-0.5 xl:py-0">
      <ArrowDown className="w-4 h-4 xl:hidden" />
      <ArrowRight className="w-4 h-4 hidden xl:block" />
    </div>
  );
}

const SUPPORT_PILLARS = [
  {
    title: 'Typed Tools',
    description:
      'Strict input checks keep every payment lookup and risk check predictable.',
    icon: Wrench,
  },
  {
    title: 'Past Case Memory',
    description:
      'Rolling session summaries and searchable masked notes recall earlier cases.',
    icon: Database,
  },
  {
    title: 'Privacy Masking Diff',
    description:
      'Before-and-after proof confirms card, SSN, and account numbers stayed hidden.',
    icon: EyeOff,
  },
];

const WORKED_EXAMPLE_STEPS = [
  {
    step: 'Input',
    badge: 'Flagged Payment',
    badgeClass: 'bg-zinc-100 text-zinc-700',
    description:
      '4 rapid wire transfers of $9,850 each ($39,400 total) sent within hours of each other, containing customer card/SSN numbers.',
  },
  {
    step: '1. Coordinator & 2. Account History',
    badge: 'Fast AI · Sequential',
    badgeClass: 'bg-sky-50 text-sky-700',
    description:
      'Masks all 18 private card, SSN, phone, and account tokens before any AI call, verifies note safety, and pulls 90-day spending baseline.',
  },
  {
    step: '3 & 4. Parallel Checkers',
    badge: 'Simultaneous',
    badgeClass: 'bg-indigo-50 text-indigo-700',
    description:
      'Bank Fraud Rules catches structuring just under the $10,000 reporting limit while Watchlist & Risk Screener checks high-risk corridor signals in parallel.',
  },
  {
    step: '5. Fraud Lead to Human Sign-Off',
    badge: 'Deep AI · Paused for Approval',
    badgeClass: 'bg-amber-50 text-amber-800',
    description:
      'Assigns a high risk score (94 / 100), explains the evidence clearly, and pauses the account freeze & suspicious activity report until a human clicks Approve.',
  },
];

export function AgentFlowDiagram({
  variant = 'architecture',
}: AgentFlowDiagramProps) {
  return (
    <div className="rounded-2xl border border-zinc-200/80 bg-white overflow-hidden">
      {/* Diagram Header */}
      <div className="px-6 py-4 border-b border-zinc-100 flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-zinc-950">
            5-Agent Payment Protection Flow
          </p>
          <p className="text-xs text-zinc-500">
            Runs in order with two fast specialists working in parallel before
            human sign-off
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-zinc-100 text-[11px] font-medium text-zinc-700">
          {variant === 'walkthrough' ? 'Live Flow Walkthrough' : 'System Flow'}
        </span>
      </div>

      {/* Visual Left-to-Right Flow Diagram */}
      <div className="p-5 sm:p-6">
        <div className="flex flex-col xl:flex-row items-stretch gap-2.5">
          {/* Input */}
          <div className="rounded-xl bg-zinc-50 p-3.5 flex flex-col justify-between gap-2 xl:w-36 shrink-0">
            <div className="flex items-center gap-2">
              <FileWarning className="w-4 h-4 text-zinc-600 shrink-0" />
              <span className="text-[11px] font-medium text-zinc-500">
                Input
              </span>
            </div>
            <p className="text-xs font-semibold text-zinc-950 leading-snug">
              Flagged Payment
            </p>
          </div>

          <FlowConnector />

          {/* 1. Coordinator */}
          <div className="rounded-xl bg-sky-50/70 p-3.5 flex flex-col justify-between gap-2 xl:w-44 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <ShieldCheck className="w-4 h-4 text-sky-700 shrink-0" />
              <span className="text-[10px] font-medium text-sky-700">
                Fast AI
              </span>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-zinc-950">
                1. Coordinator
              </p>
              <p className="text-[11px] text-zinc-600 leading-relaxed">
                Masks Cards/SSN &amp; Blocks Fake Note Commands
              </p>
            </div>
          </div>

          <FlowConnector />

          {/* 2. Account History */}
          <div className="rounded-xl bg-sky-50/70 p-3.5 flex flex-col justify-between gap-2 xl:w-40 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <History className="w-4 h-4 text-sky-700 shrink-0" />
              <span className="text-[10px] font-medium text-sky-700">
                Fast AI
              </span>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-zinc-950">
                2. Account History
              </p>
              <p className="text-[11px] text-zinc-600 leading-relaxed">
                Loads Spending Baseline
              </p>
            </div>
          </div>

          <FlowConnector />

          {/* Parallel Fork Lane */}
          <div className="rounded-xl bg-indigo-50/70 p-3 flex-1 flex flex-col justify-between gap-2 min-w-0">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-900">
                <Layers className="w-3.5 h-3.5 text-indigo-700" />
                <span>Running in Parallel</span>
              </span>
              <span className="text-[10px] font-medium text-indigo-700">
                Fast AI
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2">
              <div className="rounded-lg bg-white/85 px-3 py-2 flex items-start gap-2">
                <ShieldAlert className="w-3.5 h-3.5 text-indigo-700 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-zinc-950">
                    3. Bank Fraud Rules
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    Checks split wires &amp; limits
                  </p>
                </div>
              </div>

              <div className="rounded-lg bg-white/85 px-3 py-2 flex items-start gap-2">
                <Radar className="w-3.5 h-3.5 text-indigo-700 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-zinc-950">
                    4. Watchlist &amp; Risk Screener
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    Screens corridors &amp; card spikes
                  </p>
                </div>
              </div>
            </div>
          </div>

          <FlowConnector />

          {/* 5. Fraud Lead */}
          <div className="rounded-xl bg-emerald-50/70 p-3.5 flex flex-col justify-between gap-2 xl:w-44 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <Brain className="w-4 h-4 text-emerald-700 shrink-0" />
              <span className="text-[10px] font-medium text-emerald-700">
                Deep AI
              </span>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-zinc-950">
                5. Fraud Lead
              </p>
              <p className="text-[11px] text-zinc-600 leading-relaxed">
                Scores Risk &amp; Explains Why
              </p>
            </div>
          </div>

          <FlowConnector />

          {/* Human Sign-Off */}
          <div className="rounded-xl bg-amber-50/70 p-3.5 flex flex-col justify-between gap-2 xl:w-40 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <UserCheck className="w-4 h-4 text-amber-800 shrink-0" />
              <span className="text-[10px] font-medium text-amber-800">
                Gate
              </span>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-zinc-950">
                Human Sign-Off
              </p>
              <p className="text-[11px] text-zinc-600 leading-relaxed">
                Pauses Account Freeze &amp; Report
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Strip: Support Pillars (architecture) OR Worked Example (walkthrough) */}
      {variant === 'walkthrough' ? (
        <div className="border-t border-zinc-100">
          <div className="px-6 py-3.5 bg-zinc-50/60 border-b border-zinc-100 flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-zinc-950">
              Worked Example: Split Wires ($9.8k × 4)
            </p>
            <span className="text-[11px] text-zinc-500">
              Step-by-step trace
            </span>
          </div>

          <div className="divide-y divide-zinc-100">
            {WORKED_EXAMPLE_STEPS.map((item) => (
              <div
                key={item.step}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
              >
                <div className="space-y-1 max-w-2xl">
                  <p className="text-xs font-semibold text-zinc-950">
                    {item.step}
                  </p>
                  <p className="text-xs text-zinc-600 leading-relaxed">
                    {item.description}
                  </p>
                </div>
                <span
                  className={`self-start px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0 ${item.badgeClass}`}
                >
                  {item.badge}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="border-t border-zinc-100 grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-zinc-100">
          {SUPPORT_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div key={pillar.title} className="p-5 flex items-start gap-3">
                <Icon className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-zinc-950">
                    {pillar.title}
                  </p>
                  <p className="text-xs text-zinc-500 leading-relaxed">
                    {pillar.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
