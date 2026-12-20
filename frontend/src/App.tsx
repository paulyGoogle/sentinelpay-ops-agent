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

const DEFAULT_SESSION_ID = 'default-session';

const FALLBACK_MODELS: ModelCatalogEntry[] = [
  {
    id: 'gemini-2.5-flash',
    label: 'Gemini 2.5 Flash',
    tier: 'fast',
    description: 'Default low-latency model for triage, enrichment, and policy checks.',
    context_window: 1048576,
  },
  {
    id: 'gemini-2.5-flash-lite',
    label: 'Gemini 2.5 Flash Lite',
    tier: 'fast',
    description: 'Ultra-fast lightweight model for high-throughput alert routing.',
    context_window: 1048576,
  },
  {
    id: 'gemini-2.0-flash',
    label: 'Gemini 2.0 Flash',
    tier: 'fast',
    description: 'Fast multimodal workhorse model.',
    context_window: 1048576,
  },
  {
    id: 'gemini-2.5-pro',
    label: 'Gemini 2.5 Pro',
    tier: 'reasoning',
    description: 'Default deep reasoning model for AML disposition & SAR synthesis.',
    context_window: 1048576,
  },
  {
    id: 'gemini-3-pro-preview',
    label: 'Gemini 3 Pro Preview',
    tier: 'reasoning',
    description: 'Next-generation reasoning preview for complex financial crime patterns.',
    context_window: 1048576,
  },
];

export function App() {
  const [sessionId] = useState(DEFAULT_SESSION_ID);
  const [activeTab, setActiveTab] = useState<ActiveTab>('onepager');

  const [models, setModels] = useState<ModelCatalogEntry[]>(FALLBACK_MODELS);
  const [runtimeStatus, setRuntimeStatus] = useState<RuntimeConfigStatus>({
    mode: 'demo',
    fast_model: 'gemini-2.5-flash',
    pro_model: 'gemini-2.5-pro',
    has_runtime_key: false,
    masked_key: null,
  });
  const [modelsModalOpen, setModelsModalOpen] = useState(false);

  const [scenarios, setScenarios] = useState<ScenarioItem[]>([]);
  const [scenariosLoading, setScenariosLoading] = useState(true);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string | null>(
    null,
  );
  const [promptOverride, setPromptOverride] = useState('');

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
          if (scenariosRes.value.length > 0) {
            setSelectedScenarioId(scenariosRes.value[0].id);
          }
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

  const handleRunTriage = async (scenarioIdOverride?: string) => {
    const targetScenarioId = scenarioIdOverride ?? selectedScenarioId;
    setIsRunning(true);
    setTriageError(null);
    setHitlDecision(null);

    try {
      const response = await runAnalyze({
        session_id: sessionId,
        scenario_id: targetScenarioId,
        prompt: promptOverride.trim() ? promptOverride.trim() : null,
        fast_model: runtimeStatus.fast_model,
        pro_model: runtimeStatus.pro_model,
      });
      setAnalysis(response);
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

  const handleTriageScenario = (scenarioId: string) => {
    setSelectedScenarioId(scenarioId);
    setTriageError(null);
    setActiveTab('triage');
    void handleRunTriage(scenarioId);
  };

  const handleTriageFirstAlert = () => {
    const targetId = scenarios[0]?.id ?? selectedScenarioId;
    if (targetId) {
      handleTriageScenario(targetId);
    } else {
      setActiveTab('triage');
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
          scenariosCount={scenarios.length}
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
            onSelectScenario={(id) => {
              setSelectedScenarioId(id);
              setTriageError(null);
            }}
            scenariosLoading={scenariosLoading}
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
              onRunTriage={() => {
                if (activeTab !== 'triage') {
                  setActiveTab('triage');
                }
                void handleRunTriage();
              }}
              isRunning={isRunning}
              hasAnalysis={analysis !== null}
            />

            <main className="flex-1 bg-white overflow-y-auto">
              <div className="max-w-6xl mx-auto p-6 space-y-5">
                {activeTab === 'home' ? (
                  <DashboardHomeView
                    mode={runtimeStatus.mode}
                    scenarios={scenarios}
                    scenariosLoading={scenariosLoading}
                    analysis={analysis}
                    hitlDecision={hitlDecision}
                    onTriageScenario={handleTriageScenario}
                    onTriageFirstAlert={handleTriageFirstAlert}
                    onSelectTab={handleSelectTab}
                  />
                ) : activeTab === 'triage' ? (
                  <>
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 px-4 py-2.5 text-xs text-zinc-600">
                      <span className="font-semibold text-zinc-900">
                        Fraud Triage:
                      </span>{' '}
                      Select or override a synthetic payment alert to run the
                      parallel ADK specialist fan-out, inspect PII masking and
                      guardrails, and review any pending HITL freeze or SAR
                      gate.
                    </div>
                    <FraudTriageView
                      scenarios={scenarios}
                      selectedScenarioId={selectedScenarioId}
                      onSelectScenario={(id) => {
                        setSelectedScenarioId(id);
                        setTriageError(null);
                      }}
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
                  </>
                ) : activeTab === 'observability' ? (
                  <>
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 px-4 py-2.5 text-xs text-zinc-600">
                      <span className="font-semibold text-zinc-900">
                        Observability &amp; PII:
                      </span>{' '}
                      Inspect the OpenTelemetry span waterfall, Intent-vs-Outcome
                      tool audit log, and pre-model PII redaction diff from the
                      active trace.
                    </div>
                    <ObservabilityView
                      traceId={analysis?.trace_id ?? null}
                      piiReport={analysis?.pii_redaction_report ?? null}
                      spans={analysis?.spans ?? []}
                      intentOutcomeLogs={analysis?.intent_outcome_logs ?? []}
                      onRefreshTraces={handleRefreshTraces}
                      refreshing={tracesRefreshing}
                    />
                  </>
                ) : activeTab === 'memory' ? (
                  <>
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 px-4 py-2.5 text-xs text-zinc-600">
                      <span className="font-semibold text-zinc-900">
                        Memory &amp; Compaction:
                      </span>{' '}
                      Browse sliding-window session compaction summaries and
                      search long-term fraud case facts stored in SQLite FTS5.
                    </div>
                    <MemoryView
                      sessionId={sessionId}
                      memory={memory}
                      loading={memoryLoading}
                      error={memoryError}
                      onRefresh={loadMemory}
                    />
                  </>
                ) : (
                  <DocumentationView />
                )}
              </div>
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
