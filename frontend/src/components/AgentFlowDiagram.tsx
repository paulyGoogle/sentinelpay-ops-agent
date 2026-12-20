import { Database, EyeOff, Wrench } from 'lucide-react';

export interface AgentFlowDiagramProps {
  variant?: 'architecture' | 'walkthrough';
  activeAgentId?: string;
  onSelectAgent?: (agentId: string) => void;
  stepTimings?: Record<string, string>;
  hitlLabel?: string;
}

const SUPPORT_PILLARS = [
  {
    title: 'Typed Tools',
    description:
      'Strict input checks keep every payment lookup predictable.',
    icon: Wrench,
  },
  {
    title: 'Past Case Memory',
    description:
      'Rolling summaries and masked notes recall earlier cases.',
    icon: Database,
  },
  {
    title: 'Privacy Masking Diff',
    description:
      'Before-and-after proof shows private numbers stayed hidden.',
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

function getTagColor(tag: string, fallbackColor: string): string {
  const lower = tag.toLowerCase();
  if (lower.startsWith('done') || lower === 'clear') {
    return '#047857';
  }
  if (lower.startsWith('flagged') || lower === 'paused') {
    return '#b45309';
  }
  if (lower.startsWith('working') || lower === 'waiting') {
    return '#52525b';
  }
  return fallbackColor;
}

export function AgentFlowDiagram({
  variant = 'architecture',
  activeAgentId,
  onSelectAgent,
  stepTimings,
  hitlLabel,
}: AgentFlowDiagramProps) {
  const isEdgeActive = (...ids: string[]) =>
    Boolean(activeAgentId && ids.includes(activeAgentId));

  const edgeProps = (active: boolean) => ({
    fill: 'none' as const,
    stroke: active ? '#09090b' : '#a1a1aa',
    strokeWidth: active ? 2.5 : 1.75,
    markerEnd: active ? 'url(#arrow-active)' : 'url(#arrow-muted)',
  });

  const renderAgentNode = (params: {
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
    defaultFill: string;
    defaultStroke: string;
    defaultTag: string;
    defaultTagColor: string;
    title: string;
    job: string;
  }) => {
    const selected = activeAgentId === params.id;
    const tag = stepTimings?.[params.id] ?? params.defaultTag;
    const tagColor = getTagColor(tag, params.defaultTagColor);
    const titleY = params.height <= 86 ? params.y + 46 : params.y + 48;
    const jobY = params.height <= 86 ? params.y + 66 : params.y + 70;

    return (
      <g
        key={params.id}
        onClick={onSelectAgent ? () => onSelectAgent(params.id) : undefined}
        onKeyDown={
          onSelectAgent
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectAgent(params.id);
                }
              }
            : undefined
        }
        tabIndex={onSelectAgent ? 0 : undefined}
        role={onSelectAgent ? 'button' : undefined}
        aria-label={onSelectAgent ? `Inspect ${params.title}` : undefined}
        className={onSelectAgent ? 'cursor-pointer focus:outline-none' : undefined}
      >
        <rect
          x={params.x}
          y={params.y}
          width={params.width}
          height={params.height}
          rx={14}
          fill={selected ? '#ffffff' : params.defaultFill}
          stroke={selected ? '#09090b' : params.defaultStroke}
          strokeWidth={selected ? 2.5 : 1.5}
        />

        <text
          x={params.x + 16}
          y={params.y + 22}
          fill={tagColor}
          fontSize="10"
          fontWeight="600"
          letterSpacing="0.6"
        >
          {tag.toUpperCase()}
        </text>

        {selected ? (
          <g>
            <rect
              x={params.x + params.width - 70}
              y={params.y + 10}
              width={58}
              height={18}
              rx={9}
              fill="#09090b"
            />
            <text
              x={params.x + params.width - 41}
              y={params.y + 22}
              textAnchor="middle"
              fill="#ffffff"
              fontSize="9"
              fontWeight="600"
            >
              SELECTED
            </text>
          </g>
        ) : null}

        <text
          x={params.x + 16}
          y={titleY}
          fill="#09090b"
          fontSize="13.5"
          fontWeight="600"
        >
          {params.title}
        </text>

        <text
          x={params.x + 16}
          y={jobY}
          fill="#52525b"
          fontSize="11.5"
          fontWeight="400"
        >
          {params.job}
        </text>
      </g>
    );
  };

  const gateTag = hitlLabel ?? 'HITL GATE';
  const gateTagColor = getTagColor(gateTag, '#b45309');

  return (
    <div className="w-full overflow-hidden rounded-2xl border border-zinc-200/80 bg-white">
      {/* Header */}
      <div className="px-6 py-4 border-b border-zinc-100 flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-zinc-950">
            5-Agent Payment Protection Flowchart
          </p>
          <p className="text-xs text-zinc-500">
            {onSelectAgent
              ? 'Click any agent node to inspect how it works and view its source files'
              : 'Sequential intake, parallel specialist fork, deep synthesis, and human sign-off'}
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-zinc-100 text-[11px] font-medium text-zinc-700">
          {variant === 'walkthrough' ? 'Live Flow Walkthrough' : 'System Flow'}
        </span>
      </div>

      {/* Dot-Grid Vector Flowchart Canvas */}
      <div className="bg-zinc-50/50 bg-[radial-gradient(#e4e4e7_1px,transparent_1px)] [background-size:18px_18px] px-4 py-5 sm:px-6 sm:py-6">
        <svg
          viewBox="0 0 1160 310"
          className="block h-auto w-full select-none"
          role="img"
          aria-label="5-Agent Payment Protection Flowchart"
        >
          <defs>
            <marker
              id="arrow-muted"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#a1a1aa" />
            </marker>
            <marker
              id="arrow-active"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#09090b" />
            </marker>
          </defs>

          {/* Parallel Fan-Out Zone */}
          <rect
            x="580"
            y="18"
            width="218"
            height="274"
            rx="16"
            fill="#eef2ff"
            fillOpacity="0.55"
            stroke="#c7d2fe"
            strokeWidth="1.5"
            strokeDasharray="6 4"
          />
          <text
            x="689"
            y="40"
            textAnchor="middle"
            fill="#4338ca"
            fontSize="10"
            fontWeight="600"
            letterSpacing="1.2"
          >
            PARALLEL FAN-OUT
          </text>

          {/* Connected Edges */}
          <path
            d="M 140 155 L 170 155"
            {...edgeProps(isEdgeActive('coordinator'))}
          />
          <path
            d="M 344 155 L 374 155"
            {...edgeProps(isEdgeActive('coordinator', 'account-history'))}
          />
          <path
            d="M 548 155 C 572 155, 574 96, 594 96"
            {...edgeProps(isEdgeActive('account-history', 'fraud-rules'))}
          />
          <path
            d="M 548 155 C 572 155, 574 218, 594 218"
            {...edgeProps(isEdgeActive('account-history', 'watchlist-screener'))}
          />
          <path
            d="M 778 96 C 804 96, 806 155, 826 155"
            {...edgeProps(isEdgeActive('fraud-rules', 'fraud-lead'))}
          />
          <path
            d="M 778 218 C 804 218, 806 155, 826 155"
            {...edgeProps(isEdgeActive('watchlist-screener', 'fraud-lead'))}
          />
          <path
            d="M 996 155 L 1022 155"
            {...edgeProps(isEdgeActive('fraud-lead'))}
          />

          {/* Input Stadium Pill */}
          <g>
            <rect
              x="16"
              y="123"
              width="124"
              height="64"
              rx="32"
              fill="#ffffff"
              stroke="#d4d4d8"
              strokeWidth="1.5"
            />
            <text
              x="78"
              y="148"
              textAnchor="middle"
              fill="#71717a"
              fontSize="10"
              fontWeight="600"
              letterSpacing="0.8"
            >
              INPUT
            </text>
            <text
              x="78"
              y="167"
              textAnchor="middle"
              fill="#09090b"
              fontSize="12.5"
              fontWeight="600"
            >
              Payment Alert
            </text>
          </g>

          {/* 5 Clickable Agent Nodes */}
          {renderAgentNode({
            id: 'coordinator',
            x: 176,
            y: 109,
            width: 168,
            height: 92,
            defaultFill: '#ffffff',
            defaultStroke: '#bae6fd',
            defaultTag: 'FAST AI',
            defaultTagColor: '#0369a1',
            title: '1. Coordinator',
            job: 'Privacy & note safety',
          })}

          {renderAgentNode({
            id: 'account-history',
            x: 380,
            y: 109,
            width: 168,
            height: 92,
            defaultFill: '#ffffff',
            defaultStroke: '#bae6fd',
            defaultTag: 'FAST AI',
            defaultTagColor: '#0369a1',
            title: '2. Account History',
            job: 'Spending baseline',
          })}

          {renderAgentNode({
            id: 'fraud-rules',
            x: 600,
            y: 54,
            width: 178,
            height: 84,
            defaultFill: '#ffffff',
            defaultStroke: '#c7d2fe',
            defaultTag: 'PARALLEL',
            defaultTagColor: '#4338ca',
            title: '3. Fraud Rules',
            job: 'Split-wire & limits',
          })}

          {renderAgentNode({
            id: 'watchlist-screener',
            x: 600,
            y: 176,
            width: 178,
            height: 84,
            defaultFill: '#ffffff',
            defaultStroke: '#c7d2fe',
            defaultTag: 'PARALLEL',
            defaultTagColor: '#4338ca',
            title: '4. Watchlist Screener',
            job: 'Restricted lists',
          })}

          {renderAgentNode({
            id: 'fraud-lead',
            x: 832,
            y: 109,
            width: 164,
            height: 92,
            defaultFill: '#ffffff',
            defaultStroke: '#a7f3d0',
            defaultTag: 'DEEP AI',
            defaultTagColor: '#047857',
            title: '5. Fraud Lead',
            job: 'Risk score & plan',
          })}

          {/* Human Gate Node */}
          <g>
            <rect
              x="1028"
              y="109"
              width="116"
              height="92"
              rx="14"
              fill="#fffbeb"
              stroke="#fcd34d"
              strokeWidth="1.5"
            />
            <text
              x="1044"
              y="131"
              fill={gateTagColor}
              fontSize="10"
              fontWeight="600"
              letterSpacing="0.6"
            >
              {gateTag.toUpperCase()}
            </text>
            <text
              x="1044"
              y="157"
              fill="#09090b"
              fontSize="13.5"
              fontWeight="600"
            >
              Human Gate
            </text>
            <text
              x="1044"
              y="179"
              fill="#78350f"
              fontSize="11.5"
              fontWeight="400"
            >
              Approve / Hold
            </text>
          </g>
        </svg>
      </div>

      {/* Bottom Strip */}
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
