export type ModelTier = 'fast' | 'reasoning';
export type RuntimeMode = 'demo' | 'live';
export type ActiveTab =
  | 'onepager'
  | 'home'
  | 'triage'
  | 'agent'
  | 'observability'
  | 'memory'
  | 'documentation';

export interface ModelCatalogEntry {
  id: string;
  label: string;
  tier: ModelTier;
  description: string;
  context_window: number;
}

export interface RuntimeConfigRequest {
  session_id?: string;
  api_key?: string | null;
  clear_api_key?: boolean;
  fast_model?: string | null;
  pro_model?: string | null;
  prefer_live?: boolean | null;
}

export interface RuntimeConfigStatus {
  mode: RuntimeMode;
  fast_model: string;
  pro_model: string;
  has_runtime_key: boolean;
  masked_key: string | null;
}

export interface HealthResponse {
  status: string;
  app_name?: string;
  display_name?: string;
  mode?: RuntimeMode;
  fast_model?: string;
  pro_model?: string;
  [key: string]: unknown;
}

export interface ScenarioItem {
  id: string;
  title: string;
  category: string;
  severity: string;
  summary: string;
  payload: Record<string, unknown>;
}

export interface AgentStepTrace {
  agent_name: string;
  role: string;
  model: string;
  tier: string;
  status: string;
  latency_ms: number;
  summary: string;
  tools_called: string[];
}

export interface PolicyCheckItem {
  rule: string;
  passed: boolean;
  detail: string;
}

export interface GuardrailReport {
  passed: boolean;
  policy_checks: PolicyCheckItem[];
  self_eval_score: number;
  self_eval_verdict: string;
  blocked_reasons: string[];
}

export interface PiiRedactionReport {
  redactions_count: number;
  categories: Record<string, number>;
  sample_before_masked: string;
  sample_after_redacted: string;
  dlp_hook_mode: string;
}

export type HitlStatus =
  | 'PENDING_CONFIRMATION'
  | 'APPROVED_AND_EXECUTED'
  | 'REJECTED';

export interface HitlRequest {
  request_id: string;
  status: HitlStatus;
  action_name: string;
  risk_level: 'HIGH' | 'CRITICAL';
  hint: string;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface HitlDecisionRequest {
  approved: boolean;
  reviewer_note?: string;
  reviewer_role?: string;
}

export interface HitlDecisionResponse {
  request_id: string;
  status: 'APPROVED_AND_EXECUTED' | 'REJECTED';
  result: Record<string, unknown>;
  audit_log_entry: Record<string, unknown>;
  updated_spans: SpanRecord[];
}

export interface SpanRecord {
  span_id: string;
  parent_span_id: string | null;
  name: string;
  duration_ms: number;
  attributes: Record<string, unknown>;
  status: string;
}

export interface IntentOutcomeLog {
  timestamp: string;
  tool_name: string;
  agent_name: string;
  intent_summary: string;
  intended_args_redacted: Record<string, unknown>;
  outcome_status: string;
  outcome_summary: string;
  latency_ms: number;
}

export interface AnalyzeRequest {
  session_id: string;
  scenario_id?: string | null;
  prompt?: string | null;
  custom_payload?: Record<string, unknown> | null;
  fast_model?: string | null;
  pro_model?: string | null;
}

export interface AnalyzeResponse {
  run_id: string;
  session_id: string;
  trace_id: string;
  mode: RuntimeMode;
  models_used: Record<string, string>;
  headline: string;
  executive_summary: string;
  domain_result: Record<string, unknown>;
  agent_steps: AgentStepTrace[];
  guardrail_report: GuardrailReport;
  pii_redaction_report: PiiRedactionReport;
  hitl_request: HitlRequest | null;
  spans: SpanRecord[];
  intent_outcome_logs: IntentOutcomeLog[];
}

export interface CompactionSummaryItem {
  id?: string;
  summary: string;
  created_at?: string;
  turn_range?: string;
  token_savings?: number;
  [key: string]: unknown;
}

export interface MemoryOutputValidation {
  passed: boolean;
  self_eval_score: number;
  self_eval_verdict?: string;
  grounding_citations_present: boolean;
  policy_checks: PolicyCheckItem[];
}

export interface MemoryPiiSummary {
  redactions_count: number;
  categories: Record<string, number>;
  dlp_hook_mode?: string;
}

export interface MemoryFactItem {
  id?: string | number;
  key?: string;
  category?: string;
  content: string;
  metadata?: Record<string, unknown>;
  created_at?: string;
  score?: number;
  session_id?: string;
  [key: string]: unknown;
}

export interface MemoryResponse {
  session_id: string;
  turn_count: number;
  compaction_interval?: number;
  compaction_token_threshold?: number;
  compaction_summaries: CompactionSummaryItem[];
  memories: MemoryFactItem[];
  consolidation_jobs_count: number;
  last_consolidated_at?: string | null;
}

export interface TracesResponse {
  trace_id?: string;
  spans: SpanRecord[];
  intent_outcome_logs: IntentOutcomeLog[];
}
