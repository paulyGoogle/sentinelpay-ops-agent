import { useState, type FormEvent } from 'react';
import { RefreshCw, Search } from 'lucide-react';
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
    <div className="space-y-8">
      {/* Borderless Header */}
      <header className="pb-6 border-b border-zinc-100 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
            Past Cases &amp; Memory
          </h1>
          <p className="text-sm text-zinc-500">
            Short summaries of earlier checks in this session and searchable
            past fraud case notes.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="px-3 py-1 rounded-full bg-zinc-100/80 text-[11px] font-mono text-zinc-600">
            {sessionId}
          </span>
          <button
            type="button"
            disabled={loading}
            onClick={() => void onRefresh(searchQuery)}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-zinc-100 text-xs font-medium text-zinc-800 hover:bg-zinc-200/70 disabled:opacity-50 cursor-pointer transition-colors"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 px-5 py-3.5 text-xs text-rose-800">
          {error}
        </div>
      ) : null}

      {/* ONE Stat Strip */}
      <div className="rounded-2xl border border-zinc-200/80 bg-white grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-zinc-100 overflow-hidden">
        <div className="p-5 space-y-1">
          <p className="text-xs text-zinc-500">Checks Run</p>
          <p className="text-2xl font-semibold tracking-tight text-zinc-950 font-mono">
            {memory?.turn_count ?? 0}
          </p>
          <p className="text-[11px] text-zinc-400">
            Summarizes every {memory?.compaction_interval ?? 4} checks
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs text-zinc-500">Session Summaries</p>
          <p className="text-2xl font-semibold tracking-tight text-zinc-950 font-mono">
            {memory?.compaction_summaries.length ?? 0}
          </p>
          <p className="text-[11px] text-zinc-400">
            Limit {(memory?.compaction_token_threshold ?? 12000).toLocaleString()}{' '}
            tokens
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs text-zinc-500">Saved Case Notes</p>
          <p className="text-2xl font-semibold tracking-tight text-zinc-950 font-mono">
            {memory?.memories.length ?? 0}
          </p>
          <p className="text-[11px] text-zinc-400">
            Masked searchable database
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs text-zinc-500">Background Updates</p>
          <p className="text-2xl font-semibold tracking-tight text-zinc-950 font-mono">
            {memory?.consolidation_jobs_count ?? 0}
          </p>
          <p className="text-[11px] text-zinc-400">
            {memory?.last_consolidated_at
              ? `Last: ${memory.last_consolidated_at}`
              : 'Automatic saving active'}
          </p>
        </div>
      </div>

      {/* Session Summaries */}
      <section className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-xs font-semibold text-zinc-950">
            Session Summaries
          </h2>
          <span className="text-[11px] text-zinc-400">Rolling history</span>
        </div>

        <div className="rounded-2xl border border-zinc-200/80 bg-white divide-y divide-zinc-100 overflow-hidden">
          {memory && memory.compaction_summaries.length > 0 ? (
            memory.compaction_summaries.map((item, idx) => (
              <div
                key={item.id ?? `compaction-${idx}`}
                className="p-5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-zinc-400">
                  <span>
                    {item.turn_range
                      ? `Checks ${item.turn_range}`
                      : `Summary #${idx + 1}`}
                  </span>
                  {item.token_savings !== undefined ? (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                      -{item.token_savings} tokens
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-zinc-700 leading-relaxed">
                  {item.summary}
                </p>
              </div>
            ))
          ) : (
            <div className="p-8 text-center text-xs text-zinc-500">
              No session summaries yet. Summaries appear automatically as more
              payments are checked.
            </div>
          )}
        </div>
      </section>

      {/* Saved Case Notes */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xs font-semibold text-zinc-950">
            Saved Case Notes
          </h2>

          <form onSubmit={handleSearch} className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search past cases..."
                className="pl-8 pr-3 py-1.5 rounded-full border border-zinc-200/80 bg-white text-xs text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-full bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
            >
              Search
            </button>
            {searchQuery ? (
              <button
                type="button"
                onClick={handleClearSearch}
                className="px-3 py-1.5 rounded-full bg-zinc-100 text-xs font-medium text-zinc-700 hover:bg-zinc-200/70 cursor-pointer"
              >
                Clear
              </button>
            ) : null}
          </form>
        </div>

        <div className="rounded-2xl border border-zinc-200/80 bg-white divide-y divide-zinc-100 overflow-hidden">
          {filteredMemories.length > 0 ? (
            filteredMemories.map((fact, idx) => (
              <div
                key={fact.id ?? `fact-${idx}`}
                className="p-5 hover:bg-zinc-50/60 transition-colors space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {fact.category ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-zinc-100 text-[11px] font-medium text-zinc-700">
                        {fact.category}
                      </span>
                    ) : null}
                    {fact.key ? (
                      <span className="text-[11px] font-mono text-zinc-500">
                        {fact.key}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-400">
                    {fact.score !== undefined ? (
                      <span>match {fact.score.toFixed(2)}</span>
                    ) : null}
                    {fact.created_at ? <span>{fact.created_at}</span> : null}
                  </div>
                </div>
                <p className="text-xs text-zinc-700 leading-relaxed">
                  {fact.content}
                </p>
              </div>
            ))
          ) : (
            <div className="p-8 text-center text-xs text-zinc-500">
              No saved case notes match the current search.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
