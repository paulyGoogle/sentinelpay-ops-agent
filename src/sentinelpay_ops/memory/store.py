"""Persistent SQLite + FTS5 memory store, ADK compaction/cache builders, and async consolidator."""

from __future__ import annotations

import asyncio
import importlib
import json
import os
import re
import sqlite3
import threading
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from google import genai
from google.adk.agents.context_cache_config import ContextCacheConfig
from google.adk.apps.app import EventsCompactionConfig
from google.adk.apps.llm_event_summarizer import LlmEventSummarizer
from google.adk.models.google_llm import Gemini
from google.adk.sessions import DatabaseSessionService

from sentinelpay_ops.observability.logging_config import get_logger
from sentinelpay_ops.observability.pii_redactor import PiiRedactor, get_redactor

_logger = get_logger("sentinelpay_ops.memory.store")


def _load_compaction_defaults() -> tuple[int, int]:
    interval = 4
    token_threshold = 12000
    try:
        config_mod = importlib.import_module("sentinelpay_ops.config")
        get_settings = getattr(config_mod, "get_settings", None)
        if callable(get_settings):
            settings = get_settings()
            interval = int(getattr(settings, "compaction_interval", interval))
            token_threshold = int(
                getattr(settings, "compaction_token_threshold", token_threshold)
            )
    except Exception:
        pass
    return interval, token_threshold


def build_compaction_config(
    model_name: str = "gemini-4-hydrogen",
    api_key: str | None = None,
    *,
    compaction_interval: int | None = None,
    overlap_size: int = 1,
    token_threshold: int | None = None,
    event_retention_size: int = 4,
) -> EventsCompactionConfig:
    """Build ADK `EventsCompactionConfig` with `Gemini` + `LlmEventSummarizer` without mutating `os.environ`."""
    default_interval, default_threshold = _load_compaction_defaults()
    resolved_interval = compaction_interval or default_interval
    resolved_threshold = token_threshold or default_threshold

    if api_key:
        llm = Gemini(model=model_name, client=genai.Client(api_key=api_key))
    else:
        llm = Gemini(model=model_name)

    summarizer = LlmEventSummarizer(llm=llm)
    return EventsCompactionConfig(
        summarizer=summarizer,
        compaction_interval=resolved_interval,
        overlap_size=overlap_size,
        token_threshold=resolved_threshold,
        event_retention_size=event_retention_size,
    )


def build_context_cache_config(
    *,
    cache_intervals: int = 10,
    ttl_seconds: int = 1800,
    min_tokens: int = 1024,
) -> ContextCacheConfig:
    """Build ADK `ContextCacheConfig` for Gemini prompt/context caching."""
    return ContextCacheConfig(
        cache_intervals=cache_intervals,
        ttl_seconds=ttl_seconds,
        min_tokens=min_tokens,
    )


def create_adk_session_service(db_path: Path | str) -> DatabaseSessionService:
    """Create ADK `DatabaseSessionService` backed by async SQLite (`sqlite+aiosqlite:///...`)."""
    resolved = Path(db_path).expanduser().resolve()
    resolved.parent.mkdir(parents=True, exist_ok=True)
    db_url = f"sqlite+aiosqlite:///{resolved}"
    return DatabaseSessionService(db_url=db_url)


def _sanitize_fts_query(raw_query: str) -> str:
    """Convert arbitrary user/rule strings into safe FTS5 quoted tokens."""
    tokens = re.findall(r"[A-Za-z0-9_]+", raw_query)
    if not tokens:
        return ""
    return " OR ".join(f'"{tok}"' for tok in tokens[:12])


class PersistentMemoryStore:
    """SQLite + FTS5 persistent memory store with sliding-window compaction and Vertex AI Search hook."""

    def __init__(
        self,
        db_path: Path | str,
        *,
        max_window_events: int = 40,
        compaction_interval: int | None = None,
        vertex_search_datastore: str | None = None,
        redactor: PiiRedactor | None = None,
    ) -> None:
        self.db_path = Path(db_path).expanduser().resolve()
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.max_window_events = max(2, max_window_events)
        self.compaction_interval = (
            max(2, compaction_interval) if compaction_interval is not None else None
        )
        self.vertex_search_datastore = (
            vertex_search_datastore
            or os.getenv("VERTEX_SEARCH_DATASTORE")
            or None
        )
        self.redactor = redactor or get_redactor()
        self._lock = threading.RLock()
        self.fts5_enabled = True
        self.vertex_search_mode = self._detect_vertex_search_mode()
        self._init_schema()

    def _detect_vertex_search_mode(self) -> str:
        if not self.vertex_search_datastore:
            return "local_sqlite_fts5"
        try:
            importlib.import_module("google.cloud.discoveryengine_v1")
            return "vertex_ai_search_enabled"
        except Exception:
            return "local_sqlite_fts5_vertex_hook_ready"

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        return conn

    def _init_schema(self) -> None:
        with self._lock, self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS memory_entries (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    session_id TEXT NOT NULL,
                    category TEXT NOT NULL,
                    content TEXT NOT NULL,
                    metadata_json TEXT NOT NULL DEFAULT '{}',
                    importance REAL NOT NULL DEFAULT 0.5,
                    compacted INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_memory_entries_session
                    ON memory_entries(session_id, compacted, id);

                CREATE TABLE IF NOT EXISTS compaction_summaries (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    session_id TEXT NOT NULL,
                    summary_text TEXT NOT NULL,
                    compacted_count INTEGER NOT NULL,
                    window_start TEXT NOT NULL,
                    window_end TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_compaction_summaries_session
                    ON compaction_summaries(session_id, id);
                """
            )
            try:
                conn.executescript(
                    """
                    CREATE VIRTUAL TABLE IF NOT EXISTS memory_fts USING fts5(
                        session_id,
                        category,
                        content,
                        content='memory_entries',
                        content_rowid='id'
                    );
                    CREATE TRIGGER IF NOT EXISTS memory_entries_ai AFTER INSERT ON memory_entries BEGIN
                        INSERT INTO memory_fts(rowid, session_id, category, content)
                        VALUES (new.id, new.session_id, new.category, new.content);
                    END;
                    CREATE TRIGGER IF NOT EXISTS memory_entries_ad AFTER DELETE ON memory_entries BEGIN
                        INSERT INTO memory_fts(memory_fts, rowid, session_id, category, content)
                        VALUES ('delete', old.id, old.session_id, old.category, old.content);
                    END;
                    CREATE TRIGGER IF NOT EXISTS memory_entries_au AFTER UPDATE ON memory_entries BEGIN
                        INSERT INTO memory_fts(memory_fts, rowid, session_id, category, content)
                        VALUES ('delete', old.id, old.session_id, old.category, old.content);
                        INSERT INTO memory_fts(rowid, session_id, category, content)
                        VALUES (new.id, new.session_id, new.category, new.content);
                    END;
                    """
                )
            except sqlite3.OperationalError:
                self.fts5_enabled = False

    def save_memory(
        self,
        *,
        session_id: str,
        category: str,
        content: str,
        metadata: dict[str, Any] | None = None,
        importance: float = 0.5,
        auto_compact: bool = True,
    ) -> int:
        """Persist a PII-scrubbed memory entry and enforce sliding-window compaction."""
        clean_content, content_counts = self.redactor.redact_text(content)
        clean_category, _ = self.redactor.redact_text(category)
        clean_meta, meta_counts = self.redactor.redact_payload(dict(metadata or {}))
        if content_counts or meta_counts:
            clean_meta["_pii_scrubbed"] = True

        created_at = datetime.now(UTC).isoformat()
        meta_json = json.dumps(clean_meta, default=str)

        with self._lock, self._connect() as conn:
            cursor = conn.execute(
                """
                INSERT INTO memory_entries (session_id, category, content, metadata_json, importance, compacted, created_at)
                VALUES (?, ?, ?, ?, ?, 0, ?)
                """,
                (
                    session_id,
                    clean_category,
                    clean_content,
                    meta_json,
                    float(importance),
                    created_at,
                ),
            )
            entry_id = int(cursor.lastrowid or 0)
            conn.commit()

        if auto_compact:
            if self.compaction_interval is not None:
                self.compact_session(
                    session_id,
                    keep_recent=0,
                    trigger_threshold=self.compaction_interval,
                    inclusive=True,
                )
            else:
                self.compact_session(
                    session_id,
                    keep_recent=max(4, self.max_window_events // 2),
                    trigger_threshold=self.max_window_events,
                )
        return entry_id

    def compact_session(
        self,
        session_id: str,
        *,
        keep_recent: int = 10,
        trigger_threshold: int | None = None,
        inclusive: bool = False,
    ) -> dict[str, Any] | None:
        """Perform sliding-window compaction on older uncompacted memory entries."""
        threshold = trigger_threshold if trigger_threshold is not None else keep_recent
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                """
                SELECT id, category, content, created_at
                FROM memory_entries
                WHERE session_id = ? AND compacted = 0
                ORDER BY id ASC
                """,
                (session_id,),
            ).fetchall()

            below_threshold = (
                len(rows) < threshold if inclusive else len(rows) <= threshold
            )
            if below_threshold or len(rows) <= keep_recent:
                return None

            to_compact = rows[: len(rows) - keep_recent]
            ids_to_mark = [int(r["id"]) for r in to_compact]
            window_start = str(to_compact[0]["created_at"])
            window_end = str(to_compact[-1]["created_at"])

            snippets: list[str] = []
            for row in to_compact:
                snippet = str(row["content"]).strip().replace("\n", " ")
                if len(snippet) > 120:
                    snippet = snippet[:117] + "..."
                snippets.append(f"[{row['category']}] {snippet}")

            raw_summary = (
                f"Sliding-window compaction of {len(to_compact)} events "
                f"({window_start} -> {window_end}): " + " | ".join(snippets[:10])
            )
            clean_summary, _ = self.redactor.redact_text(raw_summary)
            created_at = datetime.now(UTC).isoformat()

            placeholders = ",".join("?" for _ in ids_to_mark)
            conn.execute(
                f"UPDATE memory_entries SET compacted = 1 WHERE id IN ({placeholders})",
                ids_to_mark,
            )
            conn.execute(
                """
                INSERT INTO compaction_summaries (
                    session_id, summary_text, compacted_count, window_start, window_end, created_at
                ) VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    session_id,
                    clean_summary,
                    len(to_compact),
                    window_start,
                    window_end,
                    created_at,
                ),
            )
            conn.commit()

        return {
            "session_id": session_id,
            "compacted_count": len(to_compact),
            "window_start": window_start,
            "window_end": window_end,
            "summary_text": clean_summary,
            "created_at": created_at,
        }

    def _search_vertex_ai_hook(self, query: str, limit: int = 5) -> list[dict[str, Any]]:
        """Optional Vertex AI Search hook; gracefully returns empty list when unconfigured."""
        if not self.vertex_search_datastore or not query.strip():
            return []
        try:
            discoveryengine = importlib.import_module("google.cloud.discoveryengine_v1")
            client = discoveryengine.SearchServiceClient()
            request = discoveryengine.SearchRequest(
                serving_config=f"{self.vertex_search_datastore}/servingConfigs/default_config",
                query=query,
                page_size=limit,
            )
            response = client.search(request=request)
            hits: list[dict[str, Any]] = []
            for res in response.results:
                doc_data = dict(res.document.derived_struct_data or {})
                clean_doc, _ = self.redactor.redact_payload(doc_data)
                hits.append(
                    {
                        "source": "vertex_ai_search",
                        "document_id": res.document.id,
                        "data": clean_doc,
                    }
                )
            return hits
        except Exception:
            return []

    def search_memory(
        self,
        query: str,
        *,
        session_id: str | None = None,
        limit: int = 10,
    ) -> list[dict[str, Any]]:
        """Full-text search across stored memories using SQLite FTS5 with safe fallback."""
        clean_query, _ = self.redactor.redact_text(query)
        fts_query = _sanitize_fts_query(clean_query)
        results: list[dict[str, Any]] = []

        with self._lock, self._connect() as conn:
            if self.fts5_enabled and fts_query:
                try:
                    if session_id:
                        rows = conn.execute(
                            """
                            SELECT m.id, m.session_id, m.category, m.content, m.metadata_json,
                                   m.importance, m.compacted, m.created_at,
                                   bm25(memory_fts) AS rank
                            FROM memory_fts
                            JOIN memory_entries m ON m.id = memory_fts.rowid
                            WHERE memory_fts MATCH ? AND m.session_id = ?
                            ORDER BY rank ASC, m.id DESC
                            LIMIT ?
                            """,
                            (fts_query, session_id, limit),
                        ).fetchall()
                    else:
                        rows = conn.execute(
                            """
                            SELECT m.id, m.session_id, m.category, m.content, m.metadata_json,
                                   m.importance, m.compacted, m.created_at,
                                   bm25(memory_fts) AS rank
                            FROM memory_fts
                            JOIN memory_entries m ON m.id = memory_fts.rowid
                            WHERE memory_fts MATCH ?
                            ORDER BY rank ASC, m.id DESC
                            LIMIT ?
                            """,
                            (fts_query, limit),
                        ).fetchall()
                    results = [self._row_to_dict(r) for r in rows]
                except sqlite3.OperationalError:
                    results = []

            if not results:
                like_term = f"%{clean_query.strip()}%"
                if session_id:
                    rows = conn.execute(
                        """
                        SELECT id, session_id, category, content, metadata_json,
                               importance, compacted, created_at
                        FROM memory_entries
                        WHERE session_id = ? AND (content LIKE ? OR category LIKE ?)
                        ORDER BY id DESC
                        LIMIT ?
                        """,
                        (session_id, like_term, like_term, limit),
                    ).fetchall()
                else:
                    rows = conn.execute(
                        """
                        SELECT id, session_id, category, content, metadata_json,
                               importance, compacted, created_at
                        FROM memory_entries
                        WHERE content LIKE ? OR category LIKE ?
                        ORDER BY id DESC
                        LIMIT ?
                        """,
                        (like_term, like_term, limit),
                    ).fetchall()
                results = [self._row_to_dict(r) for r in rows]

        vertex_hits = self._search_vertex_ai_hook(clean_query, limit=limit)
        if vertex_hits:
            results.extend(vertex_hits)
        return results[:limit]

    def get_session_memories(
        self,
        session_id: str,
        *,
        include_compacted: bool = True,
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        """Return memory entries for a session ordered newest-first."""
        with self._lock, self._connect() as conn:
            if include_compacted:
                rows = conn.execute(
                    """
                    SELECT id, session_id, category, content, metadata_json,
                           importance, compacted, created_at
                    FROM memory_entries
                    WHERE session_id = ?
                    ORDER BY id DESC
                    LIMIT ?
                    """,
                    (session_id, limit),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT id, session_id, category, content, metadata_json,
                           importance, compacted, created_at
                    FROM memory_entries
                    WHERE session_id = ? AND compacted = 0
                    ORDER BY id DESC
                    LIMIT ?
                    """,
                    (session_id, limit),
                ).fetchall()
        return [self._row_to_dict(r) for r in rows]

    def get_compaction_summaries(
        self,
        session_id: str,
        *,
        limit: int = 20,
    ) -> list[dict[str, Any]]:
        """Return sliding-window compaction summaries for a session."""
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                """
                SELECT id, session_id, summary_text, compacted_count,
                       window_start, window_end, created_at
                FROM compaction_summaries
                WHERE session_id = ?
                ORDER BY id DESC
                LIMIT ?
                """,
                (session_id, limit),
            ).fetchall()
        return [dict(r) for r in rows]

    def get_memory_snapshot(self, session_id: str) -> dict[str, Any]:
        """Return full session memory snapshot (entries, summaries, and stats) for API inspection."""
        entries = self.get_session_memories(session_id, include_compacted=True, limit=50)
        summaries = self.get_compaction_summaries(session_id, limit=20)
        with self._lock, self._connect() as conn:
            active_count = int(
                conn.execute(
                    "SELECT COUNT(*) FROM memory_entries WHERE session_id = ? AND compacted = 0",
                    (session_id,),
                ).fetchone()[0]
            )
            compacted_count = int(
                conn.execute(
                    "SELECT COUNT(*) FROM memory_entries WHERE session_id = ? AND compacted = 1",
                    (session_id,),
                ).fetchone()[0]
            )

        return {
            "session_id": session_id,
            "entries": entries,
            "compaction_summaries": summaries,
            "stats": {
                "active_entries": active_count,
                "compacted_entries": compacted_count,
                "summaries_count": len(summaries),
                "fts5_enabled": self.fts5_enabled,
                "vertex_search_mode": self.vertex_search_mode,
            },
        }

    @staticmethod
    def _row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
        metadata: dict[str, Any] = {}
        try:
            metadata = json.loads(row["metadata_json"])
        except Exception:
            metadata = {}
        return {
            "id": int(row["id"]),
            "session_id": str(row["session_id"]),
            "category": str(row["category"]),
            "content": str(row["content"]),
            "metadata": metadata,
            "importance": float(row["importance"]),
            "compacted": bool(row["compacted"]),
            "created_at": str(row["created_at"]),
        }


class AsyncMemoryConsolidator:
    """Non-blocking background memory consolidator using `asyncio.create_task`."""

    def __init__(
        self,
        store: PersistentMemoryStore,
        redactor: PiiRedactor | None = None,
    ) -> None:
        self.store = store
        self.redactor = redactor or get_redactor()
        self._tasks: set[asyncio.Task[dict[str, Any]]] = set()

    def consolidate_async(
        self,
        *,
        session_id: str,
        category: str,
        content: str,
        metadata: dict[str, Any] | None = None,
        importance: float = 0.7,
    ) -> asyncio.Task[dict[str, Any]]:
        """Schedule background consolidation via `asyncio.create_task` without blocking the caller."""
        task = asyncio.create_task(
            self.consolidate(
                session_id=session_id,
                category=category,
                content=content,
                metadata=metadata,
                importance=importance,
            )
        )
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)
        return task

    async def consolidate(
        self,
        *,
        session_id: str,
        category: str,
        content: str,
        metadata: dict[str, Any] | None = None,
        importance: float = 0.7,
    ) -> dict[str, Any]:
        """Redact PII and persist consolidated memory episode asynchronously."""
        clean_content, content_counts = self.redactor.redact_text(content)
        clean_meta, meta_counts = self.redactor.redact_payload(dict(metadata or {}))
        merged_counts = dict(content_counts)
        for key, val in meta_counts.items():
            merged_counts[key] = merged_counts.get(key, 0) + val

        entry_id = await asyncio.to_thread(
            self.store.save_memory,
            session_id=session_id,
            category=category,
            content=clean_content,
            metadata=clean_meta,
            importance=importance,
        )
        _logger.info(
            "memory_consolidated",
            session_id=session_id,
            category=category,
            entry_id=entry_id,
            redactions=merged_counts,
        )
        return {
            "entry_id": entry_id,
            "session_id": session_id,
            "category": category,
            "redactions": merged_counts,
        }

    async def flush(self) -> None:
        """Await any in-flight background consolidation tasks."""
        if not self._tasks:
            return
        pending = list(self._tasks)
        await asyncio.gather(*pending, return_exceptions=True)


__all__ = [
    "AsyncMemoryConsolidator",
    "PersistentMemoryStore",
    "build_compaction_config",
    "build_context_cache_config",
    "create_adk_session_service",
]
