import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Code2,
} from 'lucide-react';
import { AgentFlowDiagram } from './AgentFlowDiagram';
import { PythonCodeBlock } from './PythonCodeBlock';
import { AGENT_CODE_SNIPPETS } from '../data/agentCode';

export interface AgentDetailViewProps {
  agentId: string;
  onSelectAgent: (agentId: string) => void;
  onRunSampleCase: () => void;
}

interface AgentSpec {
  id: string;
  orderLabel: string;
  executionMode: string;
  modelTier: string;
  title: string;
  purposeShort: string;
  purposeAndJob: string;
  modelAndOrchestration: string;
  toolsAndSafety: string;
  workedExample: string;
  sourceCode: string[];
}

const AGENT_SPECS: AgentSpec[] = [
  {
    id: 'coordinator',
    orderLabel: 'Agent 1 of 5',
    executionMode: 'Sequential',
    modelTier: 'Fast AI',
    title: '1. Coordinator',
    purposeShort:
      'Masks private numbers and blocks fake commands hidden inside payment notes.',
    purposeAndJob:
      'Front-door coordinator that strips private identifiers and checks note safety first.',
    modelAndOrchestration:
      'Runs first on Fast AI (default: gemini-4-hydrogen) and routes the clean alert into the pipeline.',
    toolsAndSafety:
      'JSON alert parsing, pre-model Coordinator Privacy & DLP masking (SSN, PAN, account, email, phone), and untrusted payment-note trick quarantine.',
    workedExample:
      'Input: Alert with card numbers and override note -> Output: 18 tokens masked, trick blocked.',
    sourceCode: [
      'src/sentinelpay_ops/agents/orchestrator.py',
      'src/sentinelpay_ops/guardrails/policy_plugin.py',
      'src/sentinelpay_ops/observability/pii_redactor.py',
    ],
  },
  {
    id: 'account-history',
    orderLabel: 'Agent 2 of 5',
    executionMode: 'Sequential',
    modelTier: 'Fast AI',
    title: '2. Account History',
    purposeShort:
      'Validates payment fields and loads the account’s past spending baseline.',
    purposeAndJob:
      'Verifies alert fields and pulls historical account transfer totals and cadence.',
    modelAndOrchestration:
      'Runs second on Fast AI (gemini-4-hydrogen) right before the parallel specialist checks.',
    toolsAndSafety:
      'Typed payment schema validation and masked historical spending lookup.',
    workedExample:
      'Input: $142,500 payroll batch -> Output: Matches 18-month normal corporate payroll cadence.',
    sourceCode: [
      'src/sentinelpay_ops/agents/orchestrator.py',
      'src/sentinelpay_ops/tools/fraud_tools.py',
    ],
  },
  {
    id: 'fraud-rules',
    orderLabel: 'Agent 3 of 5',
    executionMode: 'Running in Parallel',
    modelTier: 'Fast AI',
    title: '3. Fraud Rules',
    purposeShort:
      'Checks split-wire thresholds, card bursts, and bank fraud limits in parallel.',
    purposeAndJob:
      'Evaluates payments against bank fraud rules to spot structuring or card spikes.',
    modelAndOrchestration:
      'Runs simultaneously with Watchlist Screener on Fast AI (gemini-4-hydrogen) to cut wait time.',
    toolsAndSafety:
      'Deterministic bank rule scorer treating payment memos strictly as data.',
    workedExample:
      'Input: 4 wires of $9,850 in 42 minutes -> Output: Flags split-wire pattern under $10,000.',
    sourceCode: [
      'src/sentinelpay_ops/agents/orchestrator.py',
      'src/sentinelpay_ops/tools/fraud_tools.py',
      'src/sentinelpay_ops/guardrails/policy_plugin.py',
    ],
  },
  {
    id: 'watchlist-screener',
    orderLabel: 'Agent 4 of 5',
    executionMode: 'Running in Parallel',
    modelTier: 'Fast AI',
    title: '4. Watchlist Screener',
    purposeShort:
      'Screens restricted receiver lists and sudden overseas card spikes concurrently.',
    purposeAndJob:
      'Checks receiver account age, country risk tiers, and cross-border card bursts.',
    modelAndOrchestration:
      'Runs simultaneously with Fraud Rules on Fast AI (gemini-4-hydrogen) before handing off.',
    toolsAndSafety:
      'Counterparty and corridor screening tools with full action-outcome logging.',
    workedExample:
      'Input: 2-day-old offshore receiver -> Output: Flags elevated offshore risk signal.',
    sourceCode: [
      'src/sentinelpay_ops/agents/orchestrator.py',
      'src/sentinelpay_ops/tools/fraud_tools.py',
    ],
  },
  {
    id: 'fraud-lead',
    orderLabel: 'Agent 5 of 5',
    executionMode: 'Sequential',
    modelTier: 'Deep AI',
    title: '5. Fraud Lead',
    purposeShort:
      'Scores overall fraud risk and pauses freezes or reports for human sign-off.',
    purposeAndJob:
      'Combines specialist findings into a plain-English risk score and next step.',
    modelAndOrchestration:
      'Runs last on Deep AI reasoning (default: gemini-4-neon), then pauses at the Human Sign-Off Gate.',
    toolsAndSafety:
      'Account freezes and compliance reports stay paused until a human clicks Approve.',
    workedExample:
      'Input: Combined split-wire + offshore risk -> Output: Risk 94/100, paused for approval.',
    sourceCode: [
      'src/sentinelpay_ops/agents/orchestrator.py',
      'src/sentinelpay_ops/tools/fraud_tools.py',
      'src/sentinelpay_ops/guardrails/policy_plugin.py',
    ],
  },
];

export function AgentDetailView({
  agentId,
  onSelectAgent,
  onRunSampleCase,
}: AgentDetailViewProps) {
  const [showCode, setShowCode] = useState(true);
  const [activeSnippetIdx, setActiveSnippetIdx] = useState(0);

  useEffect(() => {
    setShowCode(true);
    setActiveSnippetIdx(0);
  }, [agentId]);

  const currentIndex = AGENT_SPECS.findIndex((spec) => spec.id === agentId);
  const safeIndex = currentIndex >= 0 ? currentIndex : 0;
  const agent = AGENT_SPECS[safeIndex];
  const prevAgent = safeIndex > 0 ? AGENT_SPECS[safeIndex - 1] : null;
  const nextAgent =
    safeIndex < AGENT_SPECS.length - 1 ? AGENT_SPECS[safeIndex + 1] : null;
  const snippets = AGENT_CODE_SNIPPETS[agent.id] ?? AGENT_CODE_SNIPPETS.coordinator ?? [];
  const activeSnippet = snippets[activeSnippetIdx] ?? snippets[0];

  return (
    <div className="w-full py-8 space-y-8">
      {/* 1. Borderless Header */}
      <header className="mx-auto w-full max-w-5xl px-6 pb-6 border-b border-zinc-100 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-zinc-400">
            {agent.orderLabel} · {agent.executionMode} · {agent.modelTier}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
            {agent.title}
          </h1>
          <p className="text-sm text-zinc-600 leading-relaxed">
            {agent.purposeShort}
          </p>
        </div>

        <button
          type="button"
          onClick={onRunSampleCase}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
        >
          <span>Run Live Sample Case</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </header>

      {/* 2. Full-Width Flow Diagram */}
      <section className="w-full px-6 lg:px-10 space-y-2.5">
        <h2 className="text-xs font-semibold text-zinc-950">
          Where this agent sits in the workflow
        </h2>
        <AgentFlowDiagram
          variant="architecture"
          activeAgentId={agent.id}
          onSelectAgent={onSelectAgent}
        />
      </section>

      {/* 3. How It's Built Card */}
      <section className="mx-auto w-full max-w-5xl px-6 space-y-2.5">
        <h2 className="text-xs font-semibold text-zinc-950">
          How it&apos;s built
        </h2>
        <div className="rounded-2xl border border-zinc-200/80 bg-white divide-y divide-zinc-100 overflow-hidden">
          <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6">
            <span className="md:col-span-4 text-xs font-semibold text-zinc-950">
              Purpose &amp; Job
            </span>
            <p className="md:col-span-8 text-xs text-zinc-600 leading-relaxed">
              {agent.purposeAndJob}
            </p>
          </div>

          <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6">
            <span className="md:col-span-4 text-xs font-semibold text-zinc-950">
              Model &amp; Orchestration
            </span>
            <p className="md:col-span-8 text-xs text-zinc-600 leading-relaxed">
              {agent.modelAndOrchestration}
            </p>
          </div>

          <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6">
            <span className="md:col-span-4 text-xs font-semibold text-zinc-950">
              Tools &amp; Safety
            </span>
            <p className="md:col-span-8 text-xs text-zinc-600 leading-relaxed">
              {agent.toolsAndSafety}
            </p>
          </div>

          <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6">
            <span className="md:col-span-4 text-xs font-semibold text-zinc-950">
              Worked Example
            </span>
            <p className="md:col-span-8 text-xs text-zinc-600 leading-relaxed">
              {agent.workedExample}
            </p>
          </div>

          <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6">
            <span className="md:col-span-4 text-xs font-semibold text-zinc-950">
              Source Code
            </span>
            <div className="md:col-span-8 flex flex-wrap gap-2">
              {agent.sourceCode.map((filePath) => (
                <code
                  key={filePath}
                  className="px-2.5 py-1 rounded-md bg-zinc-100 text-[11px] font-mono text-zinc-800"
                >
                  {filePath}
                </code>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3b. Collapsible Syntax-Highlighted Python Code Card */}
      <section className="mx-auto w-full max-w-5xl px-6">
        <div className="rounded-2xl border border-zinc-200/80 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <Code2 className="w-4 h-4 text-zinc-700 shrink-0" />
              <span className="text-sm font-semibold text-zinc-950">
                Python implementation
              </span>
              <span className="text-xs text-zinc-400 font-mono truncate">
                {activeSnippet
                  ? `${activeSnippet.filePath.split('/').pop()} · ${snippets.length} views`
                  : `${snippets.length} views`}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowCode((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-800 hover:bg-zinc-100 transition-colors cursor-pointer shrink-0"
            >
              <span>{showCode ? 'Hide Python code' : 'Show Python code'}</span>
              {showCode ? (
                <ChevronUp className="w-3.5 h-3.5 text-zinc-500" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
              )}
            </button>
          </div>

          {showCode && activeSnippet ? (
            <div className="border-t border-zinc-100">
              <div className="px-4 py-2 border-b border-zinc-100 bg-zinc-50/50 flex flex-wrap items-center gap-1.5">
                {snippets.map((snippet, idx) => {
                  const isActive = idx === activeSnippetIdx;
                  return (
                    <button
                      key={snippet.label}
                      type="button"
                      onClick={() => setActiveSnippetIdx(idx)}
                      className={
                        isActive
                          ? 'px-3 py-1 rounded-full bg-zinc-950 text-white text-xs font-medium cursor-pointer'
                          : 'px-3 py-1 rounded-full text-zinc-600 hover:text-zinc-950 hover:bg-zinc-200/60 text-xs font-medium cursor-pointer transition-colors'
                      }
                    >
                      {snippet.label}
                    </button>
                  );
                })}
              </div>

              <PythonCodeBlock
                code={activeSnippet.code}
                filePath={activeSnippet.filePath}
              />
            </div>
          ) : null}
        </div>
      </section>

      {/* 4. Prev / Next Navigation Footer */}
      <footer className="mx-auto w-full max-w-5xl px-6 pt-4 border-t border-zinc-100 flex items-center justify-between gap-4">
        {prevAgent ? (
          <button
            type="button"
            onClick={() => onSelectAgent(prevAgent.id)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-zinc-100 text-xs font-medium text-zinc-800 hover:bg-zinc-200/70 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-zinc-500" />
            <span>Previous · {prevAgent.title}</span>
          </button>
        ) : (
          <span />
        )}

        {nextAgent ? (
          <button
            type="button"
            onClick={() => onSelectAgent(nextAgent.id)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-zinc-100 text-xs font-medium text-zinc-800 hover:bg-zinc-200/70 transition-colors cursor-pointer"
          >
            <span>Next · {nextAgent.title}</span>
            <ArrowRight className="w-3.5 h-3.5 text-zinc-500" />
          </button>
        ) : (
          <span />
        )}
      </footer>
    </div>
  );
}
