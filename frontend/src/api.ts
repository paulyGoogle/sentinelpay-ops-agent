import type {
  AnalyzeRequest,
  AnalyzeResponse,
  CompactionSummaryItem,
  HealthResponse,
  HitlDecisionRequest,
  HitlDecisionResponse,
  MemoryFactItem,
  MemoryResponse,
  ModelCatalogEntry,
  RuntimeConfigRequest,
  RuntimeConfigStatus,
  ScenarioItem,
  TracesResponse,
} from './types';

class ApiError extends Error {
  status: number;
  detail: unknown;

  constructor(message: string, status: number, detail?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!response.ok) {
    let detail: unknown = null;
    try {
      detail = await response.json();
    } catch {
      detail = await response.text().catch(() => null);
    }
    const detailMsg =
      typeof detail === 'object' && detail !== null && 'detail' in detail
        ? String((detail as Record<string, unknown>).detail)
        : `HTTP ${response.status} ${response.statusText}`;
    throw new ApiError(detailMsg, response.status, detail);
  }

  return (await response.json()) as T;
}

export async function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>('/api/health');
}

export async function fetchModels(): Promise<ModelCatalogEntry[]> {
  const data = await requestJson<
    ModelCatalogEntry[] | { models: ModelCatalogEntry[] }
  >('/api/models');
  if (Array.isArray(data)) {
    return data;
  }
  if (data && Array.isArray(data.models)) {
    return data.models;
  }
  return [];
}

export async function updateRuntimeConfig(
  payload: RuntimeConfigRequest,
): Promise<RuntimeConfigStatus> {
  return requestJson<RuntimeConfigStatus>('/api/runtime-config', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchScenarios(): Promise<ScenarioItem[]> {
  const data = await requestJson<ScenarioItem[] | { scenarios: ScenarioItem[] }>(
    '/api/scenarios',
  );
  if (Array.isArray(data)) {
    return data;
  }
  if (data && Array.isArray(data.scenarios)) {
    return data.scenarios;
  }
  return [];
}

export async function runAnalyze(
  payload: AnalyzeRequest,
): Promise<AnalyzeResponse> {
  return requestJson<AnalyzeResponse>('/api/analyze', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function submitHitlDecision(
  requestId: string,
  payload: HitlDecisionRequest,
): Promise<HitlDecisionResponse> {
  return requestJson<HitlDecisionResponse>(
    `/api/hitl/${encodeURIComponent(requestId)}/decide`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

function normalizeCompactionItem(raw: unknown): CompactionSummaryItem {
  if (typeof raw === 'string') {
    return { summary: raw };
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    return {
      ...obj,
      id: obj.id !== undefined ? String(obj.id) : undefined,
      summary: String(
        obj.summary ?? obj.content ?? obj.text ?? JSON.stringify(obj),
      ),
      created_at: obj.created_at ? String(obj.created_at) : undefined,
      turn_range: obj.turn_range ? String(obj.turn_range) : undefined,
      token_savings:
        typeof obj.token_savings === 'number' ? obj.token_savings : undefined,
    };
  }
  return { summary: String(raw) };
}

function normalizeMemoryFact(raw: unknown): MemoryFactItem {
  if (typeof raw === 'string') {
    return { content: raw };
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    return {
      ...obj,
      id:
        typeof obj.id === 'string' || typeof obj.id === 'number'
          ? obj.id
          : undefined,
      key: obj.key ? String(obj.key) : undefined,
      category: obj.category ? String(obj.category) : undefined,
      content: String(
        obj.content ?? obj.summary ?? obj.fact ?? obj.text ?? JSON.stringify(obj),
      ),
      created_at: obj.created_at ? String(obj.created_at) : undefined,
      score: typeof obj.score === 'number' ? obj.score : undefined,
    };
  }
  return { content: String(raw) };
}

export async function fetchMemory(
  sessionId: string,
  query?: string,
): Promise<MemoryResponse> {
  const params = new URLSearchParams({ session_id: sessionId });
  if (query && query.trim().length > 0) {
    params.set('q', query.trim());
  }
  const raw = await requestJson<Record<string, unknown>>(
    `/api/memory?${params.toString()}`,
  );

  const rawSummaries = Array.isArray(raw.compaction_summaries)
    ? raw.compaction_summaries
    : Array.isArray(raw.summaries)
      ? raw.summaries
      : [];

  const rawMemories = Array.isArray(raw.memories)
    ? raw.memories
    : Array.isArray(raw.long_term_memories)
      ? raw.long_term_memories
      : Array.isArray(raw.items)
        ? raw.items
        : Array.isArray(raw.facts)
          ? raw.facts
          : [];

  const consolidationJobsCount =
    typeof raw.consolidation_jobs_count === 'number'
      ? raw.consolidation_jobs_count
      : typeof raw.consolidation_jobs === 'number'
        ? raw.consolidation_jobs
        : typeof raw.async_jobs_completed === 'number'
          ? raw.async_jobs_completed
          : 0;

  return {
    session_id: String(raw.session_id ?? sessionId),
    turn_count: typeof raw.turn_count === 'number' ? raw.turn_count : 0,
    compaction_interval:
      typeof raw.compaction_interval === 'number'
        ? raw.compaction_interval
        : undefined,
    compaction_token_threshold:
      typeof raw.compaction_token_threshold === 'number'
        ? raw.compaction_token_threshold
        : undefined,
    compaction_summaries: rawSummaries.map(normalizeCompactionItem),
    memories: rawMemories.map(normalizeMemoryFact),
    consolidation_jobs_count: consolidationJobsCount,
    last_consolidated_at: raw.last_consolidated_at
      ? String(raw.last_consolidated_at)
      : null,
  };
}

export async function fetchTraces(traceId?: string): Promise<TracesResponse> {
  const params = new URLSearchParams();
  if (traceId) {
    params.set('trace_id', traceId);
  }
  const qs = params.toString();
  const raw = await requestJson<Record<string, unknown>>(
    `/api/traces${qs ? `?${qs}` : ''}`,
  );
  return {
    trace_id: raw.trace_id ? String(raw.trace_id) : traceId,
    spans: Array.isArray(raw.spans) ? raw.spans : [],
    intent_outcome_logs: Array.isArray(raw.intent_outcome_logs)
      ? raw.intent_outcome_logs
      : [],
  };
}

export { ApiError };
