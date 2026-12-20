import { useState, type FormEvent } from 'react';
import { Database, RefreshCw, Search } from 'lucide-react';
import type { MemoryResponse } from '../types';

interface MemoryViewProps {
  sessionId: string;
  memory: MemoryResponse | null;
  loading: boolean;
  error: string | null;
  onRefresh: (query?: string) => Promise<void>;
}

export function MemoryView({
  sessionId,
  memory,
  loading,
  error,
  onRefresh,
}: MemoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    void onRefresh(searchQuery);
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    void onRefresh('');
  };

  const filteredMemories = (memory?.memories ?? []).filter((item) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return true;
    }
    const hay = `${item.key ?? ''} ${item.category ?? ''} ${item.content}`.toLowerCase();
    return hay.includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-neutral-950">
            Session Memory &amp; Sliding-Window Compaction
          </h1>
          <p className="text-xs text-neutral-500 mt-1">
            SQLite-backed ADK session compaction summaries, async memory
            consolidation jobs, and FTS5 long-term fact retrieval.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-full border border-neutral-200 bg-stone-50 text-[11px] font-mono text-neutral-700">
            Session: {sessionId}
          </span>
          <button
            type="button"
            disabled={loading}
            onClick={() => void onRefresh(searchQuery)}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full border border-neutral-200 bg-white text-xs font-medium text-neutral-900 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
            />
            <span>Refresh Memory</span>
          </button>
        </div>
      </div>

      {error ? (
        <div className="p-3.5 rounded-xl border border-red-200 bg-red-50 text-xs text-red-800">
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-neutral-200 bg-white p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
            Turn Counter
          </p>
          <p className="text-2xl font-semibold font-mono text-neutral-950 mt-1">
            {memory?.turn_count ?? 0}
          </p>
          <p className="text-[11px] text-neutral-500 mt-1">
            Compaction interval: every {memory?.compaction_interval ?? 4} turns
          </p>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
            Compaction Summaries
          </p>
          <p className="text-2xl font-semibold font-mono text-neutral-950 mt-1">
            {memory?.compaction_summaries.length ?? 0}
          </p>
          <p className="text-[11px] text-neutral-500 mt-1">
            Threshold:{' '}
            {(memory?.compaction_token_threshold ?? 12000).toLocaleString()}{' '}
            tokens
          </p>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
            Long-Term FTS5 Facts
          </p>
          <p className="text-2xl font-semibold font-mono text-neutral-950 mt-1">
            {memory?.memories.length ?? 0}
          </p>
          <p className="text-[11px] text-neutral-500 mt-1">
            Redacted SQLite FTS5 index
          </p>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
            Async Consolidation Jobs
          </p>
          <p className="text-2xl font-semibold font-mono text-neutral-950 mt-1">
            {memory?.consolidation_jobs_count ?? 0}
          </p>
          <p className="text-[11px] text-neutral-500 mt-1 truncate">
            {memory?.last_consolidated_at
              ? `Last: ${memory.last_consolidated_at}`
              : 'Background worker active'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5 rounded-xl border border-neutral-200 bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-neutral-200 bg-stone-50 flex items-center justify-between">
            <h2 className="text-xs font-semibold tracking-tight text-neutral-950">
              Sliding-Window Compaction Summaries
            </h2>
            <span className="text-[11px] font-mono text-neutral-500">
              EventsCompactionConfig
            </span>
          </div>

          <div className="p-4 space-y-3">
            {memory && memory.compaction_summaries.length > 0 ? (
              memory.compaction_summaries.map((item, idx) => (
                <div
                  key={item.id ?? `compaction-${idx}`}
                  className="rounded-lg border border-neutral-200 bg-stone-50 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-neutral-500">
                    <span>
                      {item.turn_range
                        ? `Turns ${item.turn_range}`
                        : `Window #${idx + 1}`}
                    </span>
                    {item.token_savings !== undefined ? (
                      <span className="text-emerald-700">
                        -{item.token_savings} tokens
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-neutral-800 leading-relaxed">
                    {item.summary}
                  </p>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-xs text-neutral-500">
                No compaction summaries generated yet. Compaction triggers
                automatically as session turns accumulate.
              </div>
            )}
          </div>
        </section>

        <section className="lg:col-span-7 rounded-xl border border-neutral-200 bg-white overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-neutral-200 bg-stone-50 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-neutral-700" />
              <h2 className="text-xs font-semibold tracking-tight text-neutral-950">
                Long-Term FTS5 Memory Search
              </h2>
            </div>

            <form onSubmit={handleSearch} className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search FTS5 memories..."
                  className="pl-8 pr-3 py-1.5 rounded-full border border-neutral-200 bg-white text-xs text-neutral-950 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-950"
                />
              </div>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-full bg-neutral-950 text-white text-xs font-medium hover:bg-neutral-800 cursor-pointer"
              >
                Search
              </button>
              {searchQuery ? (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="px-3 py-1.5 rounded-full border border-neutral-200 bg-white text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                >
                  Clear
                </button>
              ) : null}
            </form>
          </div>

          <div className="divide-y divide-neutral-100">
            {filteredMemories.length > 0 ? (
              filteredMemories.map((fact, idx) => (
                <div
                  key={fact.id ?? `fact-${idx}`}
                  className="p-4 hover:bg-stone-50/70 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {fact.category ? (
                        <span className="px-2 py-0.5 rounded-full border border-neutral-200 bg-stone-50 text-[10px] font-mono text-neutral-700">
                          {fact.category}
                        </span>
                      ) : null}
                      {fact.key ? (
                        <span className="text-[11px] font-mono font-medium text-neutral-900">
                          {fact.key}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-mono text-neutral-400">
                      {fact.score !== undefined ? (
                        <span>score {fact.score.toFixed(2)}</span>
                      ) : null}
                      {fact.created_at ? <span>{fact.created_at}</span> : null}
                    </div>
                  </div>
                  <p className="text-xs text-neutral-800 leading-relaxed">
                    {fact.content}
                  </p>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-xs text-neutral-500">
                No long-term FTS5 memory entries match the current query.
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
