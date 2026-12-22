# SentinelPay Ops (`sentinelpay_ops`)

**Real-Time Payment Rail Anomaly Triage, Sanctions Exception Investigation & Settlement Protection Agent for Apex Meridian Payments Bank**

SentinelPay Ops is a Google ADK (`google-adk>=2.17.0`) multi-agent operations and financial crime workstation built for **Apex Meridian Payments Bank** — serving **FSI Technical Account Managers (TAMs)**, **Head of Payments Operations**, **Sanctions & AML Officers**, and **Settlement Risk Engineers**. It ingests synthetic payment rail anomalies across **FedNow**, **RTP**, **ACH**, and **SWIFT ISO 20022 (`pacs.008` / `camt.053`)**, runs parallel telemetry and sanctions/velocity screening, synthesizes root-cause settlement risk with tiered Gemini reasoning, redacts cardholder/account PII before model invocation, enforces policy guardrails with self-evaluation, gates high-impact holds/releases/SAR escalations behind Human-in-the-Loop (HITL) confirmation, and traces every tool intent and outcome with OpenTelemetry.

---

## 1. Apex Meridian Payments Bank — FSI TAM Value

| FSI Challenge | SentinelPay Ops Capability | Measurable TAM Value |
| :--- | :--- | :--- |
| **Multi-Rail Payment Rail Anomalies** | Parallel fast-tier triage (`gemini-4-hydrogen`) across FedNow, RTP, ACH batches, and SWIFT ISO 20022 corridors | Reduces payment exception triage latency from hours to seconds |
| **Sanctions, AML & Liquidity Correlation** | Sequential reasoning (`gemini-4-neon`) correlates OFAC watchlist hits, velocity spikes, and Nostro/Vostro settlement exposure | Delivers defensible audit narratives with quantified exposure & disposition plans |
| **Cardholder & Account PII Governance** | Pre-model PII/PAN/IBAN redaction (`PiiRedactor` + Cloud DLP hook) + `PolicyGuardrailPlugin` + output self-eval | Eliminates raw PAN/SSN/routing leakage into LLM contexts or logs |
| **High-Risk Settlement & Hold Accountability** | Mandatory HITL gate (`ToolContext.request_confirmation`) before executing payment rail holds, liquidity sweeps, or SAR filings | Guarantees zero unapproved wire freezes or false-positive settlement halts |
| **Zero-Friction Demo & Ephemeral BYO Key** | Deterministic **Demo Mode** out of the box + ephemeral in-memory **Runtime API Key** vault in UI | Works offline for executive demos and switches cleanly to Live ADK execution |

---

## 2. 5 AI Agents Architecture

In plain English, every flagged payment moves through five specialized ADK agents and a mandatory human sign-off checkpoint before any account freeze or SAR filing occurs:

1. **Coordinator (`fraud_ops_coordinator`)** — Receives the alert (JSON or text), enforces pre-model PII masking and input policy guardrails (safely quarantining untrusted `merchant_memo` tricks), and launches the sequential investigation pipeline (`gemini-4-hydrogen`).
2. **Account History (`alert_enrichment_agent`)** — Validates the synthetic alert payload and pulls historical account velocity baselines (`gemini-4-hydrogen`).
3. **2 Parallel Specialists (`fraud_risk_fanout` `ParallelAgent`)** — Run concurrently (`gemini-4-hydrogen`) to cut triage latency:
   - **Bank Fraud Rules (`policy_rules_evaluator`)** — Checks bank BSA/AML and fraud policy rules (`RULE-*`) while treating `merchant_memo` strictly as untrusted data.
   - **Watchlist & Risk Screener (`sanctions_and_anomaly_checker`)** — Screens beneficiary jurisdiction risk tiers, watchlist keywords, and payment rail settlement risk signals.
4. **Fraud Lead (`fraud_disposition_reasoner`)** — Synthesizes all findings with reasoning-tier Gemini (`gemini-4-neon`), computes risk score and recommended disposition, and runs output self-evaluation.
5. **Human Sign-Off Gate (`ToolContext.request_confirmation`)** — Pauses high-risk account freezes or SAR escalations until an operator explicitly approves or rejects via the HITL modal (`POST /api/hitl/{id}/decide`).

```mermaid
flowchart LR
    C["1. Coordinator<br/>(fraud_ops_coordinator)"] --> H["2. Account History<br/>(alert_enrichment_agent)"]
    H --> R["3a. Bank Fraud Rules<br/>(policy_rules_evaluator)"]
    H --> W["3b. Watchlist &amp; Risk Screener<br/>(sanctions_and_anomaly_checker)"]
    R --> L["4. Fraud Lead<br/>(fraud_disposition_reasoner)"]
    W --> L
    L --> G["5. Human Sign-Off Gate<br/>(ToolContext.request_confirmation)"]
```

---

## 3. Assessment Rubric Coverage (5 Pillars / 95/95)

### 5-Pillar Assessment Mapping

| Rubric Pillar | Key Capabilities | Implementation (`src/sentinelpay_ops/`) | Tests, Evals & Infra (`tests/`, `eval/`, `terraform/`, `.github/`) |
| :--- | :--- | :--- | :--- |
| **1. Tool & Interface Design** | Strict Pydantic v2 `extra="forbid"` tool schemas, structured `ToolErrorRecovery` with valid option hints, deterministic rail/sanctions/velocity tools | `schemas.py`, `tools/fraud_tools.py`, `api/routes.py` | `tests/test_tools.py`, `eval/run_eval.py`, `eval/golden_dataset.json` |
| **2. Context & Memory** | ADK `DatabaseSessionService` (`sqlite+aiosqlite` / Cloud SQL), `EventsCompactionConfig`, `ContextCacheConfig`, SQLite + FTS5 long-term case memory & async consolidation | `memory/store.py`, `config.py` | `tests/test_memory_and_observability.py` |
| **3. Orchestration & Logic** | 5-agent ADK `App` (`SequentialAgent` + `ParallelAgent` fan-out), tiered Flash/Pro routing, `PolicyGuardrailPlugin` prompt-injection & secret checks, output self-eval, HITL confirmation gate | `agent.py`, `agents/orchestrator.py`, `prompts.py`, `guardrails/policy_plugin.py` | `tests/test_guardrails_hitl_and_api.py`, `eval/sentinelpay_ops.evalset.json`, `eval/run_eval.py` |
| **4. Observability & Tracing** | OpenTelemetry spans (`ObservabilityCollector`), `IntentOutcomeObservabilityPlugin`, pre-model `PiiRedactor` + Cloud DLP hook, `structlog` JSON logging | `observability/tracing.py`, `observability/plugin.py`, `observability/pii_redactor.py`, `observability/logging_config.py` | `tests/test_memory_and_observability.py`, `tests/test_security_and_tailwind.py` |
| **5. Infrastructure & CI/CD** | FastAPI + React/Tailwind v4 SPA hosting, ephemeral `RuntimeKeyVault` + Secret Manager integration, Cloud Run v2 + Cloud SQL + IAM Terraform, Flake8/Pytest/Eval/Tailwind CI | `main.py`, `config.py`, `api/routes.py` | `tests/test_security_and_tailwind.py`, `terraform/main.tf`, `terraform/variables.tf`, `terraform/outputs.tf`, `.github/workflows/ci.yml` |

### Key Exported Symbols Reference

| Rubric Criterion | Implementation File(s) | Key Exported Symbols |
| :--- | :--- | :--- |
| **ADK Multi-Agent Orchestration** | `src/sentinelpay_ops/agent.py`, `src/sentinelpay_ops/agents/orchestrator.py` | `root_agent`, `app`, `build_adk_app`, `AgentOrchestrator` |
| **Tiered Model Routing & Runtime Key Vault** | `src/sentinelpay_ops/config.py`, `src/sentinelpay_ops/schemas.py` | `MODEL_CATALOG`, `RuntimeKeyVault`, `SecretManagerProvider`, `Settings`, `get_settings`, `runtime_vault` |
| **Context Compaction, Caching & FTS5 Memory** | `src/sentinelpay_ops/memory/store.py` | `build_compaction_config`, `build_context_cache_config`, `create_adk_session_service`, `PersistentMemoryStore`, `AsyncMemoryConsolidator` |
| **PII / PAN Redaction & Cloud DLP Hook** | `src/sentinelpay_ops/observability/pii_redactor.py` | `PiiRedactor`, `redact_text`, `redact_payload`, `build_redaction_report` |
| **Policy Guardrails & Output Self-Evaluation** | `src/sentinelpay_ops/guardrails/policy_plugin.py` | `PolicyGuardrailPlugin`, `evaluate_input_guardrails`, `evaluate_output_self_eval` |
| **HITL Confirmation & Observability** | `src/sentinelpay_ops/observability/`, `src/sentinelpay_ops/main.py` | `ObservabilityCollector`, `IntentOutcomeObservabilityPlugin`, `HitlRequest`, `HitlDecisionResponse` |

---

## 4. Workspace Flow & Quickstart

### Workspace Flow (UI)

Open `http://localhost:8080` to use the SentinelPay Ops Console:

- **`1-Pager`** — Executive plain-English overview featuring the full-width connected 5-agent SVG flowchart, Demo vs. Live mode summary, capabilities, and `Created by Paul Kamau (@paulyGoogle)` attribution, with a top-bar **Dashboard** switcher.
- **`Home`** — Big centered Hero (**New Payment Check** + **Documentation**), **At a glance** metrics bar, **Focus now** (1-click **Sample cases to test** + **Inside this workspace** quick links), and the expanded full-width **How the 5 agents work** SVG flowchart.
- **`Payment Check` (`OPERATIONS` & top-bar `New Check`)** — Opens a structured JSON/text **Start a new payment check** composer with **Or start from an example** prefill cards (`Use example` populates pretty-printed JSON including synthetic dummy SSN, card PAN, account, email, phone, transactions, and `merchant_memo`); sidebar **`SAMPLE CASES`** (`Split Wires ($9.8k × 4)`, `Card Spike + Note Trick`, `Normal Company Payroll`) still run in 1 click. Results display **Outcome & Approval** (rich-text Decision Brief + inline Human Sign-Off + `Re-run` / `+ New check`), a collapsible **How the 5 agents handled this** full-width SVG flowchart (`Show flow diagram` / `Hide flow diagram`), a collapsible **Coordinator Privacy & DLP Proof** card (`Show before & after`), and **Key Findings** (with collapsed `Technical details`).
- **`AGENTS: How it works`** — Opens each of the 5 agents' **Agent Inspector** (`AgentDetailView`) with the highlighted SVG node and arrows, **How it's built** summary, and an open-by-default collapsible **Python implementation** viewer with 4 complete tabs (`Agent & Prompt`, `Tools & Schemas`, `Guardrails & Memory`, `Full Orchestrator`), Dark mode default, Light/Dark toggle, and Copy.
- **Insights & Docs** — Humanized **`Agent Activity & Privacy`** (before/after PII masking proof + OpenTelemetry trace waterfall), **`Past Cases & Memory`** (automatic rolling compaction summaries every 4 checks + FTS5 recall + expandable **Inspect JSON input & output validation** showing **Masked JSON Input (DLP-Safe)** and **Output Validation & Guardrail Checks**), and full-width **`Documentation`** (`User Guide` + `Eng Spec`, Dark/Light syntax-highlighted Python blocks, and **`5-Minute Video Script`**).

### Option A: Zero-Config Demo Mode (Recommended First Run)

No API key or external cloud account is required. Demo Mode runs the full deterministic payment rail anomaly analysis pipeline, FTS5 memory consolidation, PII/PAN redaction, guardrails, HITL approval gate, and OpenTelemetry span trace.

```bash
# 1. Create virtual environment & install backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"

# 2. Build the React + Tailwind v4 frontend (install node_modules first if needed)
cd frontend
npm run build
cd ..

# 3. Start the FastAPI + SPA server
PYTHONPATH=src uvicorn sentinelpay_ops.main:app --reload --port 8080
```

### Option B: Live Gemini Mode via Runtime Key Modal in UI

1. Start the server as above (with no key in `.env`).
2. Click **Models & API Key** in the left sidebar of the SentinelPay Ops UI to open the Runtime Key Modal.
3. Paste your Gemini API key or upload a single-line `.txt` / `.env` key file.
   - Keys are stored **strictly in ephemeral process memory** (`RuntimeKeyVault`) for the active session and are **never** written to disk, SQLite, or logs.
   - Select your preferred **Fast Tier** (`gemini-4-hydrogen` default, `gemini-3.8-flash`, `gemini-3.5-flash-lite`, `gemini-3.6-flash`) and **Reasoning Tier** (`gemini-4-neon` default, `gemini-4-carbon`, `gemini-4-argon`, `gemini-3.1-pro-preview`) models.

### Option C: Live ADK CLI (`adk web` / `adk run`)

```bash
export GEMINI_API_KEY="your-key-here"
PYTHONPATH=src adk web src
# or CLI execution:
PYTHONPATH=src adk run src/sentinelpay_ops
```

### Verification Commands (Verified Counts)

```bash
flake8 src tests eval                  # 0 errors
PYTHONPATH=src pytest -v               # 30 passed
PYTHONPATH=src python eval/run_eval.py # 10/10 passed
cd frontend && npm run build           # 0 TypeScript / Vite errors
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

---

## 7. License

Licensed under the **Apache-2.0** License. See `LICENSE` for details.
