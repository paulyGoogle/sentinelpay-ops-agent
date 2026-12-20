import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type {
  IntentOutcomeLog,
  PiiRedactionReport,
  SpanRecord,
} from '../types';
import { PiiDiffStrip } from './PiiDiffStrip';

interface ObservabilityViewProps {
  traceId: string | null;
  piiReport: PiiRedactionReport | null;
  spans: SpanRecord[];
  intentOutcomeLogs: IntentOutcomeLog[];
  onRefreshTraces: () => Promise<void>;
  refreshing: boolean;
}

interface PositionedSpan {
  span: SpanRecord;
  depth: number;
  startMs: number;
  durationMs: number;
}

function layoutWaterfallSpans(spans: SpanRecord[]): {
  rows: PositionedSpan[];
  totalMs: number;
} {
  if (spans.length === 0) {
    return { rows: [], totalMs: 1 };
  }

  const byId = new Map<string, SpanRecord>();
  const childrenMap = new Map<string | null, SpanRecord[]>();

  for (const sp of spans) {
    byId.set(sp.span_id, sp);
  }

  for (const sp of spans) {
    const parentKey =
      sp.parent_span_id && byId.has(sp.parent_span_id)
        ? sp.parent_span_id
        : null;
    const list = childrenMap.get(parentKey) ?? [];
    list.push(sp);
    childrenMap.set(parentKey, list);
  }

  const rows: PositionedSpan[] = [];

  const visit = (
    node: SpanRecord,
    depth: number,
    fallbackStart: number,
  ): number => {
    const attrStart =
      typeof node.attributes?.start_offset_ms === 'number'
        ? node.attributes.start_offset_ms
        : typeof node.attributes?.offset_ms === 'number'
          ? node.attributes.offset_ms
          : fallbackStart;

    const dur = Math.max(node.duration_ms || 1, 1);
    rows.push({
      span: node,
      depth,
      startMs: attrStart,
      durationMs: dur,
    });

    const children = childrenMap.get(node.span_id) ?? [];
    let cursor = attrStart;
    for (const child of children) {
      const childIsParallel = child.attributes?.parallel === true;
      const childStart = childIsParallel ? attrStart : cursor;
      const childEnd = visit(child, depth + 1, childStart);
      if (!childIsParallel) {
        cursor = Math.max(cursor, childEnd);
      }
    }

    return Math.max(attrStart + dur, cursor);
  };

  const roots = childrenMap.get(null) ?? [];
  let globalCursor = 0;
  for (const root of roots) {
    const end = visit(root, 0, globalCursor);
    globalCursor = Math.max(globalCursor, end);
  }

  const maxEnd = rows.reduce(
    (acc, r) => Math.max(acc, r.startMs + r.durationMs),
    1,
  );

  return { rows, totalMs: maxEnd };
}

function getStatusPillClass(status: string): string {
  const s = status.toUpperCase();
  if (s === 'ERROR' || s === 'FAILED' || s === 'BLOCKED') {
    return 'border-red-200 bg-red-50 text-red-800';
  }
  if (s === 'PENDING' || s === 'PENDING_CONFIRMATION') {
    return 'border-amber-200 bg-amber-50 text-amber-800';
  }
  return 'border-emerald-200 bg-emerald-50 text-emerald-800';
}

export function ObservabilityView({
  traceId,
  piiReport,
  spans,
  intentOutcomeLogs,
  onRefreshTraces,
  refreshing,
}: ObservabilityViewProps) {
  const [selectedSpanId, setSelectedSpanId] = useState<string | null>(null);

  const { rows, totalMs } = useMemo(() => layoutWaterfallSpans(spans), [spans]);

  const selectedSpan =
    spans.find((s) => s.span_id === selectedSpanId) ?? spans[0] ?? null;

  const svgWidth = 920;
  const labelColWidth = 280;
  const chartLeft = 296;
  const chartWidth = 530;
  const durationColX = 840;
  const rowHeight = 34;
  const headerHeight = 28;
  const svgHeight = Math.max(headerHeight + rows.length * rowHeight + 12, 96);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-neutral-950">
            Observability &amp; Zero-Leakage PII Audit
          </h1>
          <p className="text-xs text-neutral-500 mt-1">
            OpenTelemetry span waterfall, before/after DLP redaction proof, and
            before_tool / after_tool Intent-vs-Outcome audit log.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {traceId ? (
            <span className="px-3 py-1.5 rounded-full border border-neutral-200 bg-stone-50 text-[11px] font-mono text-neutral-700">
              Trace: {traceId}
            </span>
          ) : null}
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void onRefreshTraces()}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full border border-neutral-200 bg-white text-xs font-medium text-neutral-900 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
            />
            <span>Refresh Traces</span>
          </button>
        </div>
      </div>

      {piiReport ? (
        <PiiDiffStrip report={piiReport} variant="full" />
      ) : (
        <div className="rounded-xl border border-neutral-200 bg-stone-50 p-5 text-xs text-neutral-500">
          Run a fraud triage scenario to inspect live DLP PII redaction diffs.
        </div>
      )}

      <section className="rounded-xl border border-neutral-200 bg-white overflow-hidden">
        <div className="px-4 py-3 border-b border-neutral-200 bg-stone-50 flex items-center justify-between">
          <div>
            <h2 className="text-xs font-semibold tracking-tight text-neutral-950">
              OpenTelemetry Trace Waterfall (SVG)
            </h2>
            <p className="text-[11px] text-neutral-500 mt-0.5">
              Click any span row to inspect redacted span attributes
            </p>
          </div>
          <span className="text-[11px] font-mono text-neutral-600">
            {rows.length} span{rows.length === 1 ? '' : 's'} · Total{' '}
            {Math.round(totalMs)}ms
          </span>
        </div>

        {rows.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500">
            No OpenTelemetry spans recorded yet. Execute a fraud triage run to
            populate the waterfall.
          </div>
        ) : (
          <div className="p-4 space-y-4">
            <div className="overflow-x-auto border border-neutral-200 rounded-lg bg-white">
              <svg
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="w-full min-w-[720px] h-auto block"
                role="img"
                aria-label="OpenTelemetry trace waterfall"
              >
                <rect
                  x={0}
                  y={0}
                  width={svgWidth}
                  height={headerHeight}
                  className="fill-stone-50"
                />
                <line
                  x1={0}
                  y1={headerHeight}
                  x2={svgWidth}
                  y2={headerHeight}
                  className="stroke-neutral-200"
                  strokeWidth={1}
                />
                <line
                  x1={labelColWidth}
                  y1={0}
                  x2={labelColWidth}
                  y2={svgHeight}
                  className="stroke-neutral-200"
                  strokeWidth={1}
                />

                <text
                  x={14}
                  y={18}
                  className="fill-neutral-500 text-[10px] font-mono uppercase"
                >
                  Span Name
                </text>
                <text
                  x={chartLeft}
                  y={18}
                  className="fill-neutral-500 text-[10px] font-mono"
                >
                  0ms
                </text>
                <text
                  x={chartLeft + chartWidth / 2}
                  y={18}
                  textAnchor="middle"
                  className="fill-neutral-400 text-[10px] font-mono"
                >
                  {Math.round(totalMs / 2)}ms
                </text>
                <text
                  x={chartLeft + chartWidth}
                  y={18}
                  textAnchor="end"
                  className="fill-neutral-500 text-[10px] font-mono"
                >
                  {Math.round(totalMs)}ms
                </text>
                <text
                  x={durationColX}
                  y={18}
                  className="fill-neutral-500 text-[10px] font-mono uppercase"
                >
                  Duration
                </text>

                {[0.25, 0.5, 0.75].map((pct) => (
                  <line
                    key={pct}
                    x1={chartLeft + chartWidth * pct}
                    y1={headerHeight}
                    x2={chartLeft + chartWidth * pct}
                    y2={svgHeight}
                    className="stroke-neutral-100"
                    strokeWidth={1}
                  />
                ))}

                {rows.map((row, idx) => {
                  const y = headerHeight + idx * rowHeight;
                  const isSelected = selectedSpan?.span_id === row.span.span_id;
                  const indent = Math.min(row.depth * 14, 56);
                  const barX =
                    chartLeft + (row.startMs / totalMs) * chartWidth;
                  const rawBarW = (row.durationMs / totalMs) * chartWidth;
                  const barW = Math.max(rawBarW, 6);
                  const isError =
                    row.span.status.toUpperCase() === 'ERROR' ||
                    row.span.status.toUpperCase() === 'FAILED';
                  const isPending =
                    row.span.status.toUpperCase().includes('PENDING');

                  const truncatedName =
                    row.span.name.length > 30
                      ? `${row.span.name.slice(0, 29)}…`
                      : row.span.name;

                  return (
                    <g
                      key={row.span.span_id}
                      onClick={() => setSelectedSpanId(row.span.span_id)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={0}
                        y={y}
                        width={svgWidth}
                        height={rowHeight}
                        className={
                          isSelected
                            ? 'fill-stone-100'
                            : idx % 2 === 0
                              ? 'fill-white hover:fill-stone-50'
                              : 'fill-stone-50/40 hover:fill-stone-50'
                        }
                      />
                      <line
                        x1={0}
                        y1={y + rowHeight}
                        x2={svgWidth}
                        y2={y + rowHeight}
                        className="stroke-neutral-100"
                        strokeWidth={1}
                      />

                      <text
                        x={14 + indent}
                        y={y + 21}
                        className="fill-neutral-900 text-[11px] font-mono"
                      >
                        {row.depth > 0 ? '└ ' : ''}
                        {truncatedName}
                      </text>

                      <rect
                        x={barX}
                        y={y + 9}
                        width={barW}
                        height={16}
                        rx={4}
                        className={
                          isError
                            ? 'fill-red-600'
                            : isPending
                              ? 'fill-amber-500'
                              : row.depth === 0
                                ? 'fill-neutral-950'
                                : 'fill-neutral-700'
                        }
                      />

                      <text
                        x={durationColX}
                        y={y + 21}
                        className="fill-neutral-700 text-[11px] font-mono"
                      >
                        {Math.round(row.durationMs)}ms
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {selectedSpan ? (
              <div className="rounded-lg border border-neutral-200 bg-stone-50 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-semibold text-neutral-950">
                      {selectedSpan.name}
                    </span>
                    <span className="text-[11px] font-mono text-neutral-500">
                      span_id={selectedSpan.span_id}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-mono font-medium ${getStatusPillClass(
                      selectedSpan.status,
                    )}`}
                  >
                    {selectedSpan.status}
                  </span>
                </div>
                <pre className="font-mono text-[11px] text-neutral-800 bg-white border border-neutral-200 rounded-md p-2.5 overflow-x-auto leading-relaxed">
                  {JSON.stringify(selectedSpan.attributes ?? {}, null, 2)}
                </pre>
              </div>
            ) : null}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-neutral-200 bg-white overflow-hidden">
        <div className="px-4 py-3 border-b border-neutral-200 bg-stone-50 flex items-center justify-between">
          <div>
            <h2 className="text-xs font-semibold tracking-tight text-neutral-950">
              Intent-vs-Outcome Tool Audit Log
            </h2>
            <p className="text-[11px] text-neutral-500 mt-0.5">
              Captured by IntentOutcomeObservabilityPlugin with PII-redacted
              arguments
            </p>
          </div>
          <span className="text-[11px] font-mono text-neutral-500">
            {intentOutcomeLogs.length} record
            {intentOutcomeLogs.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-neutral-200 text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                <th className="py-2.5 px-4">Agent / Tool</th>
                <th className="py-2.5 px-4">Recorded Intent (Before Tool)</th>
                <th className="py-2.5 px-4">Outcome (After Tool)</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-4 text-right">Latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 text-xs">
              {intentOutcomeLogs.length > 0 ? (
                intentOutcomeLogs.map((log, idx) => (
                  <tr
                    key={`${log.timestamp}-${log.tool_name}-${idx}`}
                    className="hover:bg-stone-50/70 align-top"
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-mono font-semibold text-neutral-950">
                        {log.tool_name}
                      </p>
                      <p className="text-[11px] font-mono text-neutral-500 mt-0.5">
                        {log.agent_name}
                      </p>
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <p className="text-neutral-800 leading-relaxed">
                        {log.intent_summary}
                      </p>
                      <pre className="mt-1.5 p-2 rounded border border-neutral-200 bg-stone-50 font-mono text-[10px] text-neutral-700 overflow-x-auto max-h-24">
                        {JSON.stringify(log.intended_args_redacted, null, 2)}
                      </pre>
                    </td>
                    <td className="py-3 px-4 max-w-xs text-neutral-700 leading-relaxed">
                      {log.outcome_summary}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-mono font-medium ${getStatusPillClass(
                          log.outcome_status,
                        )}`}
                      >
                        {log.outcome_status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-neutral-700 whitespace-nowrap">
                      {Math.round(log.latency_ms)}ms
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={5}
                    className="py-8 px-4 text-center text-xs text-neutral-500"
                  >
                    No intent-vs-outcome records yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
