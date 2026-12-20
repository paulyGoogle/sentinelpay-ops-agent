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

function getStatusBadgeClass(status: string): string {
  const s = status.toUpperCase();
  if (s === 'ERROR' || s === 'FAILED' || s === 'BLOCKED') {
    return 'bg-rose-50 text-rose-700';
  }
  if (s === 'PENDING' || s === 'PENDING_CONFIRMATION') {
    return 'bg-amber-50 text-amber-700';
  }
  return 'bg-emerald-50 text-emerald-700';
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
    <div className="space-y-8">
      {/* Borderless Header */}
      <header className="pb-6 border-b border-zinc-100 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
            Agent Activity &amp; Privacy
          </h1>
          <p className="text-sm text-zinc-500">
            Step-by-step timeline of what each AI agent checked, proof that
            private numbers were masked, and a log of every tool call.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {traceId ? (
            <span className="px-3 py-1 rounded-full bg-zinc-100/80 text-[11px] font-mono text-zinc-600">
              {traceId}
            </span>
          ) : null}
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void onRefreshTraces()}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-zinc-100 text-xs font-medium text-zinc-800 hover:bg-zinc-200/70 disabled:opacity-50 cursor-pointer transition-colors"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* ONE Stat Strip */}
      <div className="rounded-2xl border border-zinc-200/80 bg-white grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-zinc-100 overflow-hidden">
        <div className="p-5 space-y-1">
          <p className="text-xs text-zinc-500">Private Items Masked</p>
          <p className="text-2xl font-semibold tracking-tight text-zinc-950 font-mono">
            {piiReport?.redactions_count ?? 0}
          </p>
          <p className="text-[11px] text-zinc-400">Hidden before AI &amp; logs</p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs text-zinc-500">Agent Steps</p>
          <p className="text-2xl font-semibold tracking-tight text-zinc-950 font-mono">
            {rows.length}
          </p>
          <p className="text-[11px] text-zinc-400">Recorded timeline spans</p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs text-zinc-500">Total Time</p>
          <p className="text-2xl font-semibold tracking-tight text-zinc-950 font-mono">
            {rows.length > 0 ? `${Math.round(totalMs)}ms` : '—'}
          </p>
          <p className="text-[11px] text-zinc-400">End-to-end run duration</p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs text-zinc-500">Tool Logs</p>
          <p className="text-2xl font-semibold tracking-tight text-zinc-950 font-mono">
            {intentOutcomeLogs.length}
          </p>
          <p className="text-[11px] text-zinc-400">Planned vs. actual actions</p>
        </div>
      </div>

      {/* Privacy Proof */}
      {piiReport ? (
        <PiiDiffStrip report={piiReport} variant="full" />
      ) : (
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 text-xs text-zinc-500">
          Run a Payment Check to inspect private data masking and agent
          activity.
        </div>
      )}

      {/* Timeline Waterfall */}
      <section className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-xs font-semibold text-zinc-950">
            Agent Step Timeline
          </h2>
          <span className="text-[11px] text-zinc-400">
            Click any step to inspect details
          </span>
        </div>

        <div className="rounded-2xl border border-zinc-200/80 bg-white overflow-hidden">
          {rows.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">
              No steps recorded yet. Run a Payment Check to populate the
              timeline.
            </div>
          ) : (
            <div className="divide-y divide-zinc-100">
              <div className="overflow-x-auto">
                <svg
                  viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                  className="w-full min-w-[720px] h-auto block"
                  role="img"
                  aria-label="Agent step timeline"
                >
                  <rect
                    x={0}
                    y={0}
                    width={svgWidth}
                    height={headerHeight}
                    className="fill-zinc-50"
                  />
                  <line
                    x1={0}
                    y1={headerHeight}
                    x2={svgWidth}
                    y2={headerHeight}
                    className="stroke-zinc-200"
                    strokeWidth={1}
                  />
                  <line
                    x1={labelColWidth}
                    y1={0}
                    x2={labelColWidth}
                    y2={svgHeight}
                    className="stroke-zinc-200"
                    strokeWidth={1}
                  />

                  <text
                    x={14}
                    y={18}
                    className="fill-zinc-500 text-[10px] font-mono uppercase"
                  >
                    Step Name
                  </text>
                  <text
                    x={chartLeft}
                    y={18}
                    className="fill-zinc-500 text-[10px] font-mono"
                  >
                    0ms
                  </text>
                  <text
                    x={chartLeft + chartWidth / 2}
                    y={18}
                    textAnchor="middle"
                    className="fill-zinc-400 text-[10px] font-mono"
                  >
                    {Math.round(totalMs / 2)}ms
                  </text>
                  <text
                    x={chartLeft + chartWidth}
                    y={18}
                    textAnchor="end"
                    className="fill-zinc-500 text-[10px] font-mono"
                  >
                    {Math.round(totalMs)}ms
                  </text>
                  <text
                    x={durationColX}
                    y={18}
                    className="fill-zinc-500 text-[10px] font-mono uppercase"
                  >
                    Time
                  </text>

                  {[0.25, 0.5, 0.75].map((pct) => (
                    <line
                      key={pct}
                      x1={chartLeft + chartWidth * pct}
                      y1={headerHeight}
                      x2={chartLeft + chartWidth * pct}
                      y2={svgHeight}
                      className="stroke-zinc-100"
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
                              ? 'fill-zinc-100'
                              : idx % 2 === 0
                                ? 'fill-white hover:fill-zinc-50'
                                : 'fill-zinc-50/40 hover:fill-zinc-50'
                          }
                        />
                        <line
                          x1={0}
                          y1={y + rowHeight}
                          x2={svgWidth}
                          y2={y + rowHeight}
                          className="stroke-zinc-100"
                          strokeWidth={1}
                        />

                        <text
                          x={14 + indent}
                          y={y + 21}
                          className="fill-zinc-900 text-[11px] font-mono"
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
                              ? 'fill-rose-600'
                              : isPending
                                ? 'fill-amber-500'
                                : row.depth === 0
                                  ? 'fill-zinc-950'
                                  : 'fill-zinc-700'
                          }
                        />

                        <text
                          x={durationColX}
                          y={y + 21}
                          className="fill-zinc-700 text-[11px] font-mono"
                        >
                          {Math.round(row.durationMs)}ms
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {selectedSpan ? (
                <div className="p-5 bg-zinc-50/50 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-mono font-semibold text-zinc-950">
                      {selectedSpan.name}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${getStatusBadgeClass(
                        selectedSpan.status,
                      )}`}
                    >
                      {selectedSpan.status}
                    </span>
                  </div>
                  <pre className="font-mono text-[11px] text-zinc-700 overflow-x-auto leading-relaxed">
                    {JSON.stringify(selectedSpan.attributes ?? {}, null, 2)}
                  </pre>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </section>

      {/* Agent Actions & Results */}
      <section className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-xs font-semibold text-zinc-950">
            Agent Actions &amp; Results
          </h2>
          <span className="text-[11px] text-zinc-400">
            {intentOutcomeLogs.length} record
            {intentOutcomeLogs.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="rounded-2xl border border-zinc-200/80 bg-white divide-y divide-zinc-100 overflow-hidden">
          {intentOutcomeLogs.length > 0 ? (
            intentOutcomeLogs.map((log, idx) => (
              <div
                key={`${log.timestamp}-${log.tool_name}-${idx}`}
                className="p-5 space-y-2 hover:bg-zinc-50/60 transition-colors"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-zinc-950 font-mono">
                      {log.tool_name}
                    </span>
                    <span className="text-[11px] text-zinc-400 font-mono">
                      {log.agent_name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${getStatusBadgeClass(
                        log.outcome_status,
                      )}`}
                    >
                      {log.outcome_status}
                    </span>
                    <span className="text-[11px] font-mono text-zinc-500">
                      {Math.round(log.latency_ms)}ms
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <p className="text-zinc-700 leading-relaxed">
                    <span className="text-zinc-400">Planned: </span>
                    {log.intent_summary}
                  </p>
                  <p className="text-zinc-700 leading-relaxed">
                    <span className="text-zinc-400">Result: </span>
                    {log.outcome_summary}
                  </p>
                </div>
              </div>
            ))
          ) : (
            <div className="p-8 text-center text-xs text-zinc-500">
              No action logs recorded yet.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
