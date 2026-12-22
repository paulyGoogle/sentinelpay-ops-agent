import { useEffect, useState, type ChangeEvent } from 'react';
import { Eye, EyeOff, FileUp, Lock, Trash2, X } from 'lucide-react';
import type {
  ModelCatalogEntry,
  RuntimeConfigRequest,
  RuntimeConfigStatus,
} from '../types';

interface ModelsModalProps {
  isOpen: boolean;
  onClose: () => void;
  models: ModelCatalogEntry[];
  status: RuntimeConfigStatus;
  sessionId: string;
  onSave: (payload: RuntimeConfigRequest) => Promise<void>;
}

function parseKeyFromText(rawText: string): string {
  const lines = rawText.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const envMatch = line.match(
      /^(?:export\s+)?(?:GEMINI_API_KEY|GOOGLE_API_KEY)\s*=\s*(.+)$/,
    );
    if (envMatch && envMatch[1]) {
      return envMatch[1].trim().replace(/^['"]|['"]$/g, '');
    }
  }
  const firstNonComment = lines
    .map((l) => l.trim())
    .find((l) => l.length > 0 && !l.startsWith('#'));
  if (!firstNonComment) {
    return '';
  }
  const eqIdx = firstNonComment.indexOf('=');
  if (eqIdx > 0) {
    return firstNonComment
      .slice(eqIdx + 1)
      .trim()
      .replace(/^['"]|['"]$/g, '');
  }
  return firstNonComment.replace(/^['"]|['"]$/g, '');
}

export function ModelsModal({
  isOpen,
  onClose,
  models,
  status,
  sessionId,
  onSave,
}: ModelsModalProps) {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [fastModel, setFastModel] = useState(status.fast_model);
  const [proModel, setProModel] = useState(status.pro_model);
  const [preferLive, setPreferLive] = useState(status.mode === 'live');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setFastModel(status.fast_model);
      setProModel(status.pro_model);
      setPreferLive(status.mode === 'live');
      setError(null);
    }
  }, [isOpen, status.fast_model, status.pro_model, status.mode]);

  if (!isOpen) {
    return null;
  }

  const fastModels = models.filter((m) => m.tier === 'fast');
  const reasoningModels = models.filter((m) => m.tier === 'reasoning');

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      return;
    }
    try {
      const text = await file.text();
      const extracted = parseKeyFromText(text);
      if (!extracted) {
        setError('Could not find a Gemini API key in the selected file.');
        return;
      }
      setApiKeyInput(extracted);
      setUploadedFileName(file.name);
      setPreferLive(true);
      setError(null);
    } catch {
      setError('Failed to read the selected key file.');
    }
  };

  const handleSubmit = async () => {
    setSaving(true);
    setError(null);
    try {
      const trimmedKey = apiKeyInput.trim();
      await onSave({
        session_id: sessionId,
        api_key: trimmedKey.length > 0 ? trimmedKey : null,
        fast_model: fastModel,
        pro_model: proModel,
        prefer_live: preferLive,
      });
      setApiKeyInput('');
      setUploadedFileName(null);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to update runtime config.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleClearKey = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave({
        session_id: sessionId,
        clear_api_key: true,
        fast_model: fastModel,
        pro_model: proModel,
        prefer_live: false,
      });
      setApiKeyInput('');
      setUploadedFileName(null);
      setPreferLive(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to clear API key from RAM.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-neutral-950/30 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="models-modal-title"
    >
      <div className="w-full max-w-xl bg-white border border-neutral-200 rounded-xl shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
          <div>
            <h2
              id="models-modal-title"
              className="text-base font-semibold tracking-tight text-neutral-950"
            >
              Models &amp; Runtime API Key
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Configure Gemini models and live execution credentials for session{' '}
              <span className="font-mono text-neutral-700">{sessionId}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-950 hover:bg-neutral-100 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-stone-50 border border-neutral-200 text-xs text-neutral-700">
            <Lock className="w-4 h-4 text-neutral-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-medium text-neutral-950">
                Ephemeral RAM-Only Credential Handling
              </p>
              <p className="text-neutral-600 leading-relaxed">
                Your Gemini API key is held strictly in ephemeral backend process
                RAM for this session, never persisted to SQLite/disk, never
                stored in browser localStorage, and never written to structured
                logs.
              </p>
            </div>
          </div>

          {error ? (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
              {error}
            </div>
          ) : null}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="gemini-api-key-input"
                className="text-xs font-medium text-neutral-900"
              >
                Gemini API Key
              </label>
              {status.has_runtime_key && status.masked_key ? (
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-800">
                  Active in RAM: {status.masked_key}
                </span>
              ) : (
                <span className="text-[11px] font-mono text-neutral-400">
                  No key in RAM
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  id="gemini-api-key-input"
                  type={showKey ? 'text' : 'password'}
                  value={apiKeyInput}
                  onChange={(e) => {
                    setApiKeyInput(e.target.value);
                    if (e.target.value.trim().length > 0) {
                      setPreferLive(true);
                    }
                  }}
                  placeholder={
                    status.has_runtime_key
                      ? 'Paste new key to replace key in RAM...'
                      : 'Paste AIza... Gemini API key'
                  }
                  autoComplete="off"
                  className="w-full pl-3 pr-9 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono text-neutral-950 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-950"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                  aria-label={showKey ? 'Hide API key' : 'Show API key'}
                >
                  {showKey ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-neutral-200 bg-white text-xs font-medium text-neutral-900 hover:bg-neutral-50 cursor-pointer shrink-0">
                <FileUp className="w-3.5 h-3.5 text-neutral-600" />
                <span>Upload .txt/.env</span>
                <input
                  type="file"
                  accept=".txt,.env,.key"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            {uploadedFileName ? (
              <p className="text-[11px] font-mono text-neutral-600">
                Loaded key from <span className="font-medium">{uploadedFileName}</span>{' '}
                (ready to apply to RAM)
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="fast-model-select"
                className="block text-xs font-medium text-neutral-900"
              >
                Fast Model (Triage &amp; Parallel Agents)
              </label>
              <select
                id="fast-model-select"
                value={fastModel}
                onChange={(e) => setFastModel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono text-neutral-950 focus:outline-none focus:border-neutral-950"
              >
                {fastModels.length > 0 ? (
                  fastModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} · {m.id}
                    </option>
                  ))
                ) : (
                  <option value={fastModel}>{fastModel}</option>
                )}
              </select>
              <p className="text-[11px] text-neutral-500">
                {fastModels.find((m) => m.id === fastModel)?.description ??
                  'Low-latency ingestion, enrichment, policy & sanctions checks.'}
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="pro-model-select"
                className="block text-xs font-medium text-neutral-900"
              >
                Reasoning Model (Disposition Pro)
              </label>
              <select
                id="pro-model-select"
                value={proModel}
                onChange={(e) => setProModel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono text-neutral-950 focus:outline-none focus:border-neutral-950"
              >
                {reasoningModels.length > 0 ? (
                  reasoningModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} · {m.id}
                    </option>
                  ))
                ) : (
                  <option value={proModel}>{proModel}</option>
                )}
              </select>
              <p className="text-[11px] text-neutral-500">
                {reasoningModels.find((m) => m.id === proModel)?.description ??
                  'Deep AML/fraud disposition synthesis & SAR rationale.'}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between p-3.5 rounded-lg border border-neutral-200 bg-stone-50">
            <div>
              <p className="text-xs font-medium text-neutral-950">
                Execution Mode
              </p>
              <p className="text-[11px] text-neutral-500 mt-0.5">
                {preferLive
                  ? 'Live Gemini ADK Runner (falls back to Demo if no key is configured)'
                  : 'Deterministic Demo Engine (zero external API calls)'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPreferLive((prev) => !prev)}
              className={
                preferLive
                  ? 'px-3.5 py-1.5 rounded-full text-xs font-medium bg-neutral-950 text-white cursor-pointer transition-colors'
                  : 'px-3.5 py-1.5 rounded-full text-xs font-medium bg-white text-neutral-900 border border-neutral-200 cursor-pointer transition-colors'
              }
            >
              {preferLive ? 'Live Gemini' : 'Demo Mode'}
            </button>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-neutral-200 bg-stone-50 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={saving || !status.has_runtime_key}
            onClick={handleClearKey}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-neutral-200 bg-white text-xs font-medium text-neutral-900 hover:bg-neutral-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5 text-neutral-600" />
            <span>Clear from RAM</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-full border border-neutral-200 bg-white text-xs font-medium text-neutral-900 hover:bg-neutral-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSubmit}
              className="px-4 py-1.5 rounded-full bg-neutral-950 text-white text-xs font-medium hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Applying...' : 'Apply Settings'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
