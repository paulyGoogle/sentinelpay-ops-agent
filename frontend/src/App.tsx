import { useCallback, useEffect, useState } from 'react';
import {
  fetchHealth,
  fetchMemory,
  fetchModels,
  fetchScenarios,
  fetchTraces,
  runAnalyze,
  submitHitlDecision,
  updateRuntimeConfig,
} from './api';
import type {
  ActiveTab,
  AnalyzeResponse,
  HitlDecisionRequest,
  HitlDecisionResponse,
  MemoryResponse,
  ModelCatalogEntry,
  RuntimeConfigRequest,
  RuntimeConfigStatus,
  ScenarioItem,
} from './types';
import { TopBar } from './components/TopBar';
import { Sidebar } from './components/Sidebar';
import { ModelsModal } from './components/ModelsModal';
import { FraudTriageView } from './components/FraudTriageView';
import { ObservabilityView } from './components/ObservabilityView';
import { MemoryView } from './components/MemoryView';
import { DocumentationView } from './components/DocumentationView';
import { OnePagerView } from './components/OnePagerView';
import { DashboardHomeView } from './components/DashboardHomeView';
import { AgentDetailView } from './components/AgentDetailView';

const AGENT_LABELS: Record<string, string> = {
  coordinator: '1. Coordinator',
  'account-history': '2. Account History',
  'fraud-rules': '3. Fraud Rules',
  'watchlist-screener': '4. Watchlist Screener',
  'fraud-lead': '5. Fraud Lead',
};

const DEFAULT_SESSION_ID = 'default-session';

const FALLBACK_MODELS: ModelCatalogEntry[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (Default Fast)',
    tier: 'fast',
    description:
      'Fast Gemini 4 intelligence for payment alert triage, PII routing, and parallel fraud/watchlist screening.',
    context_window: 1048576,
  },
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    tier: 'fast',
    description:
      'Stable Flash model for autonomous agents, structured tool calling, and payment rail rules.',
    context_window: 1048576,
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    tier: 'fast',
    description:
      'Fastest, lowest-cost model for ultra-low-latency alert routing and high-throughput screening.',
    context_window: 1048576,
  },
  {
    id: 'gemini-3.6-flash',
    label: 'Gemini 3.6 Flash',
    tier: 'fast',
    description:
      'Balanced Flash model for fast multimodal parsing and everyday agentic workflows.',
    context_window: 1048576,
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon (Default Reasoning)',
    tier: 'reasoning',
    description:
      'Frontier-level Gemini 4 reasoning with fast end-to-end fraud disposition and SAR synthesis.',
    context_window: 1048576,
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon (Frontier Max)',
    tier: 'reasoning',
    description:
      'Strongest Gemini 4 reasoning model for complex multi-rail AML correlation, security auditing, and financial crime synthesis.',
    context_window: 1048576,
  },
  {
    id: 'gemini-4-argon',
    label: 'Gemini 4 Argon (Efficient Reasoning)',
    tier: 'reasoning',
    description:
      'Efficient Gemini 4 frontier reasoning model with faster responses and lower token spend per turn than Carbon.',
    context_window: 1048576,
  },
  {
    id: 'gemini-3.1-pro-preview',
    label: 'Gemini 3.1 Pro (Preview)',
    tier: 'reasoning',
    description:
      'Gemini 3.1 Pro preview reasoning model (replaces shut-down Gemini 3 Pro Preview).',
    context_window: 1048576,
  },
];

export function App() {
  const [sessionId] = useState(DEFAULT_SESSION_ID);
  const [activeTab, setActiveTab] = useState<ActiveTab>('onepager');

  const [models, setModels] = useState<ModelCatalogEntry[]>(FALLBACK_MODELS);
  const [runtimeStatus, setRuntimeStatus] = useState<RuntimeConfigStatus>({
    mode: 'demo',
    fast_model: 'gemini-4-hydrogen',
    pro_model: 'gemini-4-neon',
    has_runtime_key: false,
    masked_key: null,
  });
  const [modelsModalOpen, setModelsModalOpen] = useState(false);

  const [scenarios, setScenarios] = useState<ScenarioItem[]>([]);
  const [scenariosLoading, setScenariosLoading] = useState(true);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string | null>(
    null,
  );
  const [selectedAgentId, setSelectedAgentId] = useState<string>('coordinator');
  const [promptOverride, setPromptOverride] = useState('');
  const [composerMode, setComposerMode] = useState(true);

  const [isRunning, setIsRunning] = useState(false);
  const [triageError, setTriageError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [hitlDecision, setHitlDecision] = useState<HitlDecisionResponse | null>(
    null,
  );

  const [tracesRefreshing, setTracesRefreshing] = useState(false);
  const [memory, setMemory] = useState<MemoryResponse | null>(null);
  const [memoryLoading, setMemoryLoading] = useState(false);
  const [memoryError, setMemoryError] = useState<string | null>(null);

  const loadMemory = useCallback(
    async (query?: string) => {
      setMemoryLoading(true);
      setMemoryError(null);
      try {
        const mem = await fetchMemory(sessionId, query);
        setMemory(mem);
      } catch (err) {
        setMemoryError(
          err instanceof Error
            ? err.message
            : 'Unable to load session memory state.',
        );
      } finally {
        setMemoryLoading(false);
      }
    },
    [sessionId],
  );

  useEffect(() => {
    let cancelled = false;

    const bootstrap = async () => {
      setScenariosLoading(true);
      try {
        const [healthRes, modelsRes, scenariosRes, configRes] =
          await Promise.allSettled([
            fetchHealth(),
            fetchModels(),
            fetchScenarios(),
            updateRuntimeConfig({ session_id: sessionId }),
          ]);

        if (cancelled) {
          return;
        }

        if (modelsRes.status === 'fulfilled' && modelsRes.value.length > 0) {
          setModels(modelsRes.value);
        }

        if (scenariosRes.status === 'fulfilled') {
          setScenarios(scenariosRes.value);
        }

        if (configRes.status === 'fulfilled') {
          setRuntimeStatus(configRes.value);
        } else if (healthRes.status === 'fulfilled') {
          const h = healthRes.value;
          setRuntimeStatus((prev) => ({
            ...prev,
            mode: h.mode === 'live' ? 'live' : prev.mode,
            fast_model: h.fast_model ?? prev.fast_model,
            pro_model: h.pro_model ?? prev.pro_model,
          }));
        }
      } finally {
        if (!cancelled) {
          setScenariosLoading(false);
        }
      }
    };

    void bootstrap();
    void loadMemory();

    return () => {
      cancelled = true;
    };
  }, [sessionId, loadMemory]);

  const handleSaveRuntimeConfig = async (payload: RuntimeConfigRequest) => {
    const updated = await updateRuntimeConfig(payload);
    setRuntimeStatus(updated);
  };

  const handleRunTriage = async (
    scenarioIdOverride?: string | null,
    promptTextOverride?: string,
  ) => {
    const targetScenarioId =
      scenarioIdOverride !== undefined ? scenarioIdOverride : selectedScenarioId;
    const effectivePrompt =
      promptTextOverride !== undefined ? promptTextOverride : promptOverride;
    const trimmedPrompt = effectivePrompt.trim();

    let parsedCustomPayload: Record<string, unknown> | null = null;
    let promptToSend: string | null = trimmedPrompt ? trimmedPrompt : null;

    if (trimmedPrompt.startsWith('{')) {
      try {
        const parsed: unknown = JSON.parse(trimmedPrompt);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          parsedCustomPayload = parsed as Record<string, unknown>;
          promptToSend = null;
        } else {
          setTriageError(
            'JSON alert payload must be a JSON object (e.g. { "alert_id": "...", "amount_usd": 9850 }).',
          );
          return;
        }
      } catch (parseErr) {
        const detail =
          parseErr instanceof Error ? parseErr.message : 'Invalid JSON syntax.';
        setTriageError(`Invalid JSON payment alert payload: ${detail}`);
        return;
      }
    }

    setIsRunning(true);
    setTriageError(null);
    setHitlDecision(null);

    try {
      const response = await runAnalyze({
        session_id: sessionId,
        scenario_id: targetScenarioId,
        prompt: promptToSend,
        custom_payload: parsedCustomPayload,
        fast_model: runtimeStatus.fast_model,
        pro_model: runtimeStatus.pro_model,
      });
      setAnalysis(response);
      setComposerMode(false);
      void loadMemory();
    } catch (err) {
      setTriageError(
        err instanceof Error
          ? err.message
          : 'Failed to execute fraud triage pipeline.',
      );
    } finally {
      setIsRunning(false);
    }
  };

  const handleStartNewCheck = () => {
    setComposerMode(true);
    setSelectedScenarioId(null);
    setPromptOverride('');
    setAnalysis(null);
    setHitlDecision(null);
    setTriageError(null);
    setActiveTab('triage');
  };

  const handleSelectScenario = (scenarioId: string) => {
    setComposerMode(false);
    setSelectedScenarioId(scenarioId);
    setPromptOverride('');
    setAnalysis(null);
    setHitlDecision(null);
    setTriageError(null);
    setActiveTab('triage');
    void handleRunTriage(scenarioId, '');
  };

  const handleSelectExampleInComposer = (scenario: ScenarioItem) => {
    setSelectedScenarioId(scenario.id);
    setTriageError(null);
    setPromptOverride(JSON.stringify(scenario.payload ?? {}, null, 2));
  };

  const handleClearComposerExample = () => {
    setSelectedScenarioId(null);
  };

  const handleSelectAgent = (agentId: string) => {
    setSelectedAgentId(agentId);
    setActiveTab('agent');
  };

  const handleTriageFirstAlert = () => {
    const targetId = scenarios[0]?.id;
    if (targetId) {
      handleSelectScenario(targetId);
    } else {
      handleStartNewCheck();
    }
  };

  const handleSubmitHitlDecision = async (
    requestId: string,
    decision: HitlDecisionRequest,
  ) => {
    const response = await submitHitlDecision(requestId, decision);
    setHitlDecision(response);
    setAnalysis((prev) => {
      if (!prev) {
        return prev;
      }
      const existingSpanIds = new Set(prev.spans.map((s) => s.span_id));
      const newSpans = (response.updated_spans ?? []).filter(
        (s) => !existingSpanIds.has(s.span_id),
      );
      const mergedSpans = prev.spans
        .map((s) => {
          const updated = (response.updated_spans ?? []).find(
            (u) => u.span_id === s.span_id,
          );
          return updated ?? s;
        })
        .concat(newSpans);

      return {
        ...prev,
        hitl_request: prev.hitl_request
          ? { ...prev.hitl_request, status: response.status }
          : null,
        spans: mergedSpans,
      };
    });
    void loadMemory();
  };

  const handleRefreshTraces = useCallback(async () => {
    setTracesRefreshing(true);
    try {
      const res = await fetchTraces(analysis?.trace_id);
      setAnalysis((prev) => {
        if (!prev) {
          return prev;
        }
        return {
          ...prev,
          spans: res.spans.length > 0 ? res.spans : prev.spans,
          intent_outcome_logs:
            res.intent_outcome_logs.length > 0
              ? res.intent_outcome_logs
              : prev.intent_outcome_logs,
        };
      });
    } finally {
      setTracesRefreshing(false);
    }
  }, [analysis?.trace_id]);

  const handleSelectTab = (tab: ActiveTab) => {
    if (tab === 'triage') {
      handleStartNewCheck();
      return;
    }
    setActiveTab(tab);
    if (tab === 'memory') {
      void loadMemory();
    } else if (tab === 'observability' && analysis?.trace_id) {
      void handleRefreshTraces();
    }
  };

  return (
    <>
      {activeTab === 'onepager' ? (
        <OnePagerView
          mode={runtimeStatus.mode}
          onOpenDashboard={() => handleSelectTab('home')}
          onSelectTab={handleSelectTab}
          onOpenModelsModal={() => setModelsModalOpen(true)}
        />
      ) : (
        <div className="min-h-screen flex flex-col lg:flex-row bg-white text-zinc-950">
          <Sidebar
            activeTab={activeTab}
            onSelectTab={handleSelectTab}
            scenarios={scenarios}
            selectedScenarioId={selectedScenarioId}
            onSelectScenario={handleSelectScenario}
            scenariosLoading={scenariosLoading}
            hasSampleResult={!composerMode && selectedScenarioId !== null && (analysis !== null || isRunning)}
            selectedAgentId={selectedAgentId}
            onSelectAgent={handleSelectAgent}
            mode={runtimeStatus.mode}
            fastModel={runtimeStatus.fast_model}
            proModel={runtimeStatus.pro_model}
            hasRuntimeKey={runtimeStatus.has_runtime_key}
            maskedKey={runtimeStatus.masked_key}
            onOpenModelsModal={() => setModelsModalOpen(true)}
          />

          <div className="flex-1 flex flex-col min-w-0 min-h-0">
            <TopBar
              activeTab={activeTab}
              onSelectTab={handleSelectTab}
              onNewCheck={handleStartNewCheck}
              isRunning={isRunning}
              selectedAgentLabel={AGENT_LABELS[selectedAgentId]}
            />

            <main className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto bg-white">
              {activeTab === 'documentation' ? (
                <DocumentationView />
              ) : activeTab === 'agent' ? (
                <AgentDetailView
                  agentId={selectedAgentId}
                  onSelectAgent={handleSelectAgent}
                  onRunSampleCase={handleTriageFirstAlert}
                />
              ) : activeTab === 'home' ? (
                <DashboardHomeView
                  mode={runtimeStatus.mode}
                  scenarios={scenarios}
                  scenariosLoading={scenariosLoading}
                  analysis={analysis}
                  hitlDecision={hitlDecision}
                  onTriageScenario={handleSelectScenario}
                  onTriageFirstAlert={handleTriageFirstAlert}
                  onSelectTab={handleSelectTab}
                />
              ) : activeTab === 'triage' ? (
                <FraudTriageView
                  scenarios={scenarios}
                  selectedScenarioId={selectedScenarioId}
                  composerMode={composerMode}
                  onNewCheck={handleStartNewCheck}
                  onSelectExample={handleSelectExampleInComposer}
                  onClearExample={handleClearComposerExample}
                  promptOverride={promptOverride}
                  onChangePromptOverride={setPromptOverride}
                  onRunTriage={() => handleRunTriage()}
                  isRunning={isRunning}
                  analysis={analysis}
                  hitlDecision={hitlDecision}
                  onSubmitHitlDecision={handleSubmitHitlDecision}
                  fastModel={runtimeStatus.fast_model}
                  proModel={runtimeStatus.pro_model}
                  error={triageError}
                />
              ) : (
                <div className="mx-auto w-full max-w-5xl px-6 py-8">
                  {activeTab === 'observability' ? (
                    <ObservabilityView
                      traceId={analysis?.trace_id ?? null}
                      piiReport={analysis?.pii_redaction_report ?? null}
                      spans={analysis?.spans ?? []}
                      intentOutcomeLogs={analysis?.intent_outcome_logs ?? []}
                      onRefreshTraces={handleRefreshTraces}
                      refreshing={tracesRefreshing}
                    />
                  ) : (
                    <MemoryView
                      sessionId={sessionId}
                      memory={memory}
                      loading={memoryLoading}
                      error={memoryError}
                      onRefresh={loadMemory}
                    />
                  )}
                </div>
              )}
            </main>
          </div>
        </div>
      )}

      {modelsModalOpen ? (
        <ModelsModal
          isOpen={modelsModalOpen}
          onClose={() => setModelsModalOpen(false)}
          models={models}
          status={runtimeStatus}
          sessionId={sessionId}
          onSave={handleSaveRuntimeConfig}
        />
      ) : null}
    </>
  );
}

export default App;
