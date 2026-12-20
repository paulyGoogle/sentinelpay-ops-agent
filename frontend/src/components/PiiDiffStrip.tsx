import { ShieldCheck } from 'lucide-react';
import type { PiiRedactionReport } from '../types';

interface PiiDiffStripProps {
  report: PiiRedactionReport;
  variant?: 'compact' | 'full';
}

const CORE_PII_KEYS = ['PAN', 'SSN', 'ABA', 'EMAIL', 'PHONE'];

export function PiiDiffStrip({
  report,
  variant = 'compact',
}: PiiDiffStripProps) {
  const normalizedEntries = new Map<string, number>();
  for (const key of CORE_PII_KEYS) {
    normalizedEntries.set(key, 0);
  }
  for (const [rawKey, count] of Object.entries(report.categories ?? {})) {
    const upper = rawKey.toUpperCase();
    normalizedEntries.set(upper, (normalizedEntries.get(upper) ?? 0) + count);
  }

  const categoryList = Array.from(normalizedEntries.entries());

  return (
    <div className="rounded-xl border border-neutral-200 bg-white overflow-hidden">
      <div className="px-4 py-3 border-b border-neutral-200 bg-stone-50 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
          <span className="text-xs font-semibold tracking-tight text-neutral-950">
            Zero-Leakage PII Redaction Diff
          </span>
          <span className="px-2 py-0.5 rounded-full border border-neutral-200 bg-white text-[11px] font-mono text-neutral-700">
            {report.redactions_count} redacted
          </span>
        </div>

        <span className="text-[11px] font-mono text-neutral-500">
          Hook: {report.dlp_hook_mode || 'before_model + before_tool'}
        </span>
      </div>

      <div className="p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {categoryList.map(([cat, count]) => {
            const active = count > 0;
            return (
              <span
                key={cat}
                className={
                  active
                    ? 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-neutral-950 bg-neutral-950 text-white text-[11px] font-mono'
                    : 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-neutral-200 bg-stone-50 text-neutral-500 text-[11px] font-mono'
                }
              >
                <span>{cat}</span>
                <span
                  className={
                    active
                      ? 'px-1.5 py-0.2 rounded-full bg-white/15 text-white'
                      : 'text-neutral-400'
                  }
                >
                  {count}
                </span>
              </span>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="rounded-lg border border-neutral-200 bg-stone-50 p-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">
                Ingress Sample (Masked Before DLP)
              </span>
              <span className="text-[10px] font-mono text-neutral-400">
                RAW NEVER LOGGED
              </span>
            </div>
            <pre
              className={
                variant === 'full'
                  ? 'font-mono text-xs text-neutral-800 whitespace-pre-wrap break-all leading-relaxed'
                  : 'font-mono text-xs text-neutral-800 whitespace-pre-wrap break-all leading-relaxed max-h-28 overflow-y-auto'
              }
            >
              {report.sample_before_masked || 'No PII-bearing snippet detected.'}
            </pre>
          </div>

          <div className="rounded-lg border border-neutral-200 bg-white p-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">
                Redacted Output (Sent to Gemini &amp; OTel)
              </span>
              <span className="text-[10px] font-mono text-emerald-700">
                DLP SANITIZED
              </span>
            </div>
            <pre
              className={
                variant === 'full'
                  ? 'font-mono text-xs text-neutral-950 whitespace-pre-wrap break-all leading-relaxed'
                  : 'font-mono text-xs text-neutral-950 whitespace-pre-wrap break-all leading-relaxed max-h-28 overflow-y-auto'
              }
            >
              {report.sample_after_redacted || 'No redactions required.'}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
