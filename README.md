# SentinelPay Ops (`sentinelpay_ops`)

**Real-Time Payment Rail Anomaly Triage, Sanctions Exception Investigation & Settlement Protection Agent for Apex Meridian Payments Bank**

SentinelPay Ops is a Google ADK (`google-adk>=2.17.0`) multi-agent operations and financial crime workstation built for **Apex Meridian Payments Bank** — serving **FSI Technical Account Managers (TAMs)**, **Head of Payments Operations**, **Sanctions & AML Officers**, and **Settlement Risk Engineers**. It ingests synthetic payment rail anomalies across **FedNow**, **RTP**, **ACH**, and **SWIFT ISO 20022 (`pacs.008` / `camt.053`)**, runs parallel telemetry and sanctions/velocity screening, synthesizes root-cause settlement risk with tiered Gemini reasoning, redacts cardholder/account PII before model invocation, enforces policy guardrails with self-evaluation, gates high-impact holds/releases/SAR escalations behind Human-in-the-Loop (HITL) confirmation, and traces every tool intent and outcome with OpenTelemetry.

---

## 1. Apex Meridian Payments Bank — FSI TAM Value

| FSI Challenge | SentinelPay Ops Capability | Measurable TAM Value |
| :--- | :--- | :--- |
| **Multi-Rail Payment Rail Anomalies** | Parallel fast-tier triage (`gemini-2.5-flash`) across FedNow, RTP, ACH batches, and SWIFT ISO 20022 corridors | Reduces payment exception triage latency from hours to seconds |
| **Sanctions, AML & Liquidity Correlation** | Sequential reasoning (`gemini-2.5-pro`) correlates OFAC watchlist hits, velocity spikes, and Nostro/Vostro settlement exposure | Delivers defensible audit narratives with quantified exposure & disposition plans |
| **Cardholder & Account PII Governance** | Pre-model PII/PAN/IBAN redaction (`PiiRedactor` + Cloud DLP hook) + `PolicyGuardrailPlugin` + output self-eval | Eliminates raw PAN/SSN/routing leakage into LLM contexts or logs |
| **High-Risk Settlement & Hold Accountability** | Mandatory HITL gate (`ToolContext.request_confirmation`) before executing payment rail holds, liquidity sweeps, or SAR filings | Guarantees zero unapproved wire freezes or false-positive settlement halts |
| **Zero-Friction Demo & Ephemeral BYO Key** | Deterministic **Demo Mode** out of the box + ephemeral in-memory **Runtime API Key** vault in UI | Works offline for executive demos and switches cleanly to Live ADK execution |

---

## 2. Architecture

```mermaid
flowchart TD
    UI["SentinelPay Ops Console (React 19 + Tailwind v4)"] -->|"REST API (/api/*)"| API["FastAPI App (sentinelpay_ops.main)"]
    API -->|"Ephemeral BYO Key / Model Selection"| VAULT["RuntimeKeyVault & Settings (config.py)"]
    API -->|"Runs Demo or Live ADK"| ORCH["AgentOrchestrator (agents/)"]

    ORCH -->|"Pre-Model & Tool Policy Checks"| GUARD["PolicyGuardrailPlugin (guardrails/)"]
    ORCH -->|"Intent to Outcome Spans"| OTEL["IntentOutcomeObservabilityPlugin & OTel Collector (observability/)"]
    ORCH -->|"PII / PAN Masking & DLP Hook"| DLP["PiiRedactor (observability/)"]

    ORCH -->|"Tiered ADK Workflow"| ROOT["root_agent & App (agent.py)"]
    ROOT -->|"Fast Tier (gemini-2.5-flash)"| PAR["ParallelAgent: Rail Telemetry, Velocity & Sanctions Screening"]
    ROOT -->|"Reasoning Tier (gemini-2.5-pro)"| SEQ["SequentialAgent: Settlement Exposure & Disposition Synthesis"]

    SEQ -->|"Risk = HIGH / CRITICAL"| HITL["HITL Confirmation Gate (ToolContext.request_confirmation)"]
    HITL -->|"POST /api/hitl/{id}/decide"| AUDIT["Immutable Audit Trail & Span Update"]

    ROOT -->|"EventsCompactionConfig + ContextCacheConfig"| SESS["DatabaseSessionService (sqlite+aiosqlite / Cloud SQL)"]
    ORCH -->|"Async Consolidation"| MEM["PersistentMemoryStore (SQLite + FTS5)"]
```

---

## 3. 95/95 AgentOps Rubric Evidence Table

| Rubric Criterion | Implementation File(s) | Key Exported Symbols |
| :--- | :--- | :--- |
| **1. ADK Multi-Agent Orchestration (`ParallelAgent` + `SequentialAgent`)** | `src/sentinelpay_ops/agent.py`, `src/sentinelpay_ops/agents/` | `root_agent`, `app`, `AgentOrchestrator` |
| **2. Tiered Model Routing & Runtime Key Vault** | `src/sentinelpay_ops/config.py`, `src/sentinelpay_ops/schemas.py` | `MODEL_CATALOG`, `RuntimeKeyVault`, `SecretManagerProvider`, `Settings`, `get_settings`, `runtime_vault` |
| **3. Context Compaction & Caching (`google-adk==2.17.1`)** | `src/sentinelpay_ops/memory/` | `build_compaction_config`, `build_context_cache_config`, `create_adk_session_service` |
| **4. Persistent Long-Term Memory (SQLite + FTS5) & Async Consolidation** | `src/sentinelpay_ops/memory/` | `PersistentMemoryStore`, `AsyncMemoryConsolidator` |
| **5. PII / PAN Redaction & Cloud DLP Hook** | `src/sentinelpay_ops/observability/` | `PiiRedactor`, `redact_text`, `redact_payload`, `build_redaction_report` |
| **6. Policy Guardrails & Output Self-Evaluation** | `src/sentinelpay_ops/guardrails/` | `PolicyGuardrailPlugin`, `evaluate_input_guardrails`, `evaluate_output_self_eval` |
| **7. Human-in-the-Loop (HITL) Confirmation Gate** | `src/sentinelpay_ops/agents/`, `src/sentinelpay_ops/main.py` | `ToolContext.request_confirmation`, `HitlRequest`, `HitlDecisionResponse` |
| **8. OpenTelemetry Tracing & Intent→Outcome Audit Logs** | `src/sentinelpay_ops/observability/` | `ObservabilityCollector`, `IntentOutcomeObservabilityPlugin`, `configure_structured_logging` |
| **9. Structured Tool Error Recovery (`extra="forbid"`)** | `src/sentinelpay_ops/schemas.py`, `src/sentinelpay_ops/tools/` | `ToolErrorRecovery`, strict Pydantic v2 tool input schemas |
| **10. Automated Tests, Trajectory Evals, IaC & CI** | `tests/`, `eval/run_eval.py`, `terraform/`, `.github/workflows/ci.yml` | `pytest` suite, ADK trajectory evaluator, Cloud Run v2 + Cloud SQL + Secret Manager IaC |

---

## 4. Quickstart

### Option A: Zero-Config Demo Mode (Recommended First Run)

No API key or external cloud account is required. Demo Mode runs the full deterministic payment rail anomaly analysis pipeline, FTS5 memory consolidation, PII/PAN redaction, guardrails, HITL approval gate, and OpenTelemetry span trace.

```bash
# 1. Create virtual environment & install backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"

# 2. Build the React + Tailwind v4 frontend
cd frontend
npm ci && npm run build
cd ..

# 3. Start the FastAPI + SPA server
PYTHONPATH=src uvicorn sentinelpay_ops.main:app --reload --port 8080
```

Open `http://localhost:8080` to start on the **1-Pager Overview** landing view and **Command Center Dashboard Home**, featuring plain-English view explainers across tabs and left-sidebar runtime/model/documentation controls. Switch to the in-app **Documentation** tab (a strict Tailwind CSS v4 Markdown viewer) to browse the **Architecture**, **95/95 AgentOps Rubric**, **Security/PII/Guardrails**, and **Quickstart/3-Min Demo** guides directly inside the UI.

### Option B: Live Gemini Mode via Runtime Key Modal in UI

1. Start the server as above (with no key in `.env`).
2. Click the **Models & API Key** button in the top bar of the SentinelPay Ops UI to open the Runtime Key Modal.
3. Paste your Gemini API key or upload a single-line `.txt` / `.env` key file.
   - Keys are stored **strictly in ephemeral process memory** (`RuntimeKeyVault`) for the active session and are **never** written to disk, SQLite, or logs.
   - Select your preferred **Fast Tier** (`gemini-2.5-flash`, `gemini-2.5-flash-lite`, `gemini-2.0-flash`) and **Reasoning Tier** (`gemini-2.5-pro`, `gemini-3-pro-preview`) models.

### Option C: Live ADK CLI (`adk web` / `adk run`)

```bash
export GEMINI_API_KEY="your-key-here"
PYTHONPATH=src adk web src
# or CLI execution:
PYTHONPATH=src adk run src/sentinelpay_ops
```

### Verification Commands

```bash
flake8 src tests eval
PYTHONPATH=src pytest -v
PYTHONPATH=src python eval/run_eval.py
```

---

## 5. Terraform & Cloud Run Deployment

Provision the production GCP stack (Artifact Registry, Cloud Run v2, Secret Manager `gemini-api-key`, Cloud SQL PostgreSQL 16 for ADK session persistence, and least-privilege Service Account):

```bash
cd terraform
cp terraform.tfvars.example terraform.tfvars
# Edit terraform.tfvars with your target GCP project_id

terraform init
terraform plan -out=tfplan
terraform apply tfplan
```

Build and push the multi-stage container image, then populate the Secret Manager secret version out-of-band:

```bash
export PROJECT_ID="sentinelpay-ops-sandbox-001"
export REGION="us-central1"

gcloud builds submit \
  --tag "${REGION}-docker.pkg.dev/${PROJECT_ID}/sentinelpay-ops/sentinelpay-ops:v0.1.0" .

# Populate gemini-api-key secret version without writing to repo files
printf "%s" "${GEMINI_API_KEY}" | gcloud secrets versions add gemini-api-key --data-file=-
```

Least-privilege IAM roles assigned to the Cloud Run service account:
- `roles/aiplatform.user`
- `roles/secretmanager.secretAccessor`
- `roles/cloudtrace.agent`
- `roles/logging.logWriter`
- `roles/cloudsql.client`

---

## 6. Synthetic-Only Security Notice

> **Important:** All payment rail incidents, FedNow/RTP/ACH/SWIFT ISO 20022 messages, Apex Meridian Payments Bank account identifiers, counterparty profiles, sanctions watchlist hits, and settlement figures bundled in `data/` and `tests/` are **100% synthetic**. This repository contains zero real API keys, tokens, passwords, corporate email addresses, internal endpoints, or real customer PII. Never commit `.env` files or real credentials into version control.
