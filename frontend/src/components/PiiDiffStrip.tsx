import { ShieldCheck } from 'lucide-react';
import type { PiiRedactionReport } from '../types';

interface PiiDiffStripProps {
  report: PiiRedactionReport;
  variant?: 'compact' | 'full';
}

const CORE_PII_KEYS = ['PAN', 'SSN', 'ABA', 'EMAIL', 'PHONE'];

const CATEGORY_ALIAS: Record<string, string> = {
  ABA_ACCOUNT: 'ABA',
  US_PHONE: 'PHONE',
  API_KEY: 'API KEY',
};

export function PiiDiffStrip({
  report,
  variant = 'compact',
}: PiiDiffStripProps) {
  const normalizedEntries = new Map<string, number>();
  for (const key of CORE_PII_KEYS) {
    normalizedEntries.set(key, 0);
  }
  for (const [rawKey, count] of Object.entries(report.categories ?? {})) {
    const rawUpper = rawKey.toUpperCase();
    const mapped = CATEGORY_ALIAS[rawUpper] ?? rawUpper;
    normalizedEntries.set(mapped, (normalizedEntries.get(mapped) ?? 0) + count);
  }

  const categoryList = Array.from(normalizedEntries.entries());

  return (
    <div className="rounded-2xl border border-zinc-200/80 bg-white overflow-hidden">
      <div className="px-5 py-3.5 border-b border-zinc-100 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
          <span className="text-xs font-semibold tracking-tight text-zinc-950">
            Private Data Masking Proof
          </span>
          <span className="px-2 py-0.5 rounded-full bg-zinc-100 text-[11px] font-mono text-zinc-700">
            {report.redactions_count} masked
          </span>
        </div>

        <span className="text-[11px] text-zinc-400">
          Masked before AI &amp; logs
        </span>
      </div>

      <div className="px-5 py-3 border-b border-zinc-100 flex flex-wrap items-center gap-2">
        {categoryList.map(([cat, count]) => {
          const active = count > 0;
          return (
            <span
              key={cat}
              className={
                active
                  ? 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-zinc-950 text-white text-[11px] font-mono'
                  : 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-zinc-100 text-zinc-500 text-[11px] font-mono'
              }
            >
              <span>{cat}</span>
              <span className={active ? 'text-zinc-300' : 'text-zinc-400'}>
                {count}
              </span>
            </span>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-zinc-100">
        <div className="p-5 space-y-1.5 bg-zinc-50/40">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-zinc-500">
              Incoming Sample (Never Logged)
            </span>
          </div>
          <pre
            className={
              variant === 'full'
                ? 'font-mono text-xs text-zinc-700 whitespace-pre-wrap break-all leading-relaxed'
                : 'font-mono text-xs text-zinc-700 whitespace-pre-wrap break-all leading-relaxed max-h-28 overflow-y-auto'
            }
          >
            {report.sample_before_masked || 'No private numbers detected.'}
          </pre>
        </div>

        <div className="p-5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-zinc-500">
              Masked Output (Safe for AI &amp; Logs)
            </span>
            <span className="text-[11px] font-medium text-emerald-700">
              Masked
            </span>
          </div>
          <pre
            className={
              variant === 'full'
                ? 'font-mono text-xs text-zinc-950 whitespace-pre-wrap break-all leading-relaxed'
                : 'font-mono text-xs text-zinc-950 whitespace-pre-wrap break-all leading-relaxed max-h-28 overflow-y-auto'
            }
          >
            {report.sample_after_redacted || 'No masking required.'}
          </pre>
        </div>
      </div>
    </div>
  );
}
