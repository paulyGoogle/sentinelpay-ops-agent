import React, { useMemo, useRef, useState } from 'react';
import { Braces, Check, Copy, Moon, Sun } from 'lucide-react';

export interface JsonCodeEditorProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
  defaultTheme?: 'dark' | 'light';
  ariaLabel?: string;
}

type JsonTokenKind =
  | 'key'
  | 'string'
  | 'number'
  | 'boolean'
  | 'null'
  | 'brace'
  | 'punctuation'
  | 'plain';

interface JsonToken {
  kind: JsonTokenKind;
  text: string;
}

const DARK_TOKEN_CLASS: Record<JsonTokenKind, string> = {
  key: 'text-sky-300',
  string: 'text-emerald-300',
  number: 'text-amber-300',
  boolean: 'text-violet-400',
  null: 'text-rose-400',
  brace: 'text-zinc-400',
  punctuation: 'text-zinc-500',
  plain: 'text-zinc-200',
};

const LIGHT_TOKEN_CLASS: Record<JsonTokenKind, string> = {
  key: 'text-sky-700',
  string: 'text-emerald-700',
  number: 'text-amber-700',
  boolean: 'text-violet-700',
  null: 'text-rose-600',
  brace: 'text-zinc-500',
  punctuation: 'text-zinc-400',
  plain: 'text-zinc-800',
};

function looksLikeJson(text: string): boolean {
  const trimmed = text.trimStart();
  return trimmed.startsWith('{') || trimmed.startsWith('[');
}

function tokenizeJson(source: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  let i = 0;
  const len = source.length;

  while (i < len) {
    const ch = source[i];

    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      let j = i + 1;
      while (
        j < len &&
        (source[j] === ' ' ||
          source[j] === '\t' ||
          source[j] === '\n' ||
          source[j] === '\r')
      ) {
        j += 1;
      }
      tokens.push({ kind: 'plain', text: source.slice(i, j) });
      i = j;
      continue;
    }

    if (ch === '"') {
      let j = i + 1;
      while (j < len) {
        if (source[j] === '\\') {
          j = Math.min(len, j + 2);
          continue;
        }
        if (source[j] === '"') {
          j += 1;
          break;
        }
        if (source[j] === '\n') {
          break;
        }
        j += 1;
      }

      let lookahead = j;
      while (
        lookahead < len &&
        (source[lookahead] === ' ' ||
          source[lookahead] === '\t' ||
          source[lookahead] === '\r' ||
          source[lookahead] === '\n')
      ) {
        lookahead += 1;
      }

      const isKey = source[lookahead] === ':';
      tokens.push({
        kind: isKey ? 'key' : 'string',
        text: source.slice(i, j),
      });
      i = j;
      continue;
    }

    if (ch === '{' || ch === '}' || ch === '[' || ch === ']') {
      tokens.push({ kind: 'brace', text: ch });
      i += 1;
      continue;
    }

    if (ch === ':' || ch === ',') {
      tokens.push({ kind: 'punctuation', text: ch });
      i += 1;
      continue;
    }

    if (
      (ch >= '0' && ch <= '9') ||
      (ch === '-' && i + 1 < len && source[i + 1] >= '0' && source[i + 1] <= '9')
    ) {
      const match = source
        .slice(i)
        .match(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/);
      if (match) {
        tokens.push({ kind: 'number', text: match[0] });
        i += match[0].length;
        continue;
      }
    }

    if (
      source.startsWith('true', i) &&
      !/[A-Za-z0-9_]/.test(source[i + 4] ?? '')
    ) {
      tokens.push({ kind: 'boolean', text: 'true' });
      i += 4;
      continue;
    }

    if (
      source.startsWith('false', i) &&
      !/[A-Za-z0-9_]/.test(source[i + 5] ?? '')
    ) {
      tokens.push({ kind: 'boolean', text: 'false' });
      i += 5;
      continue;
    }

    if (
      source.startsWith('null', i) &&
      !/[A-Za-z0-9_]/.test(source[i + 4] ?? '')
    ) {
      tokens.push({ kind: 'null', text: 'null' });
      i += 4;
      continue;
    }

    tokens.push({ kind: 'plain', text: ch });
    i += 1;
  }

  return tokens;
}

export function JsonCodeEditor({
  id,
  value,
  onChange,
  placeholder,
  inputRef,
  defaultTheme = 'dark',
  ariaLabel,
}: JsonCodeEditorProps) {
  const [theme, setTheme] = useState<'dark' | 'light'>(defaultTheme);
  const [copied, setCopied] = useState(false);
  const [formattedFlash, setFormattedFlash] = useState(false);
  const internalRef = useRef<HTMLTextAreaElement | null>(null);
  const activeRef = inputRef ?? internalRef;

  const isDark = theme === 'dark';
  const tokenClassMap = isDark ? DARK_TOKEN_CLASS : LIGHT_TOKEN_CLASS;
  const isEmpty = value.length === 0;
  const trimmed = value.trim();

  const jsonMeta = useMemo(() => {
    if (!trimmed) {
      return {
        mode: 'empty' as const,
        valid: false,
        error: null as string | null,
        lineCount: 0,
      };
    }

    const lineCount = value.replace(/\r\n/g, '\n').split('\n').length;
    if (!looksLikeJson(trimmed)) {
      return {
        mode: 'text' as const,
        valid: false,
        error: null as string | null,
        lineCount,
      };
    }

    try {
      JSON.parse(trimmed);
      return {
        mode: 'json' as const,
        valid: true,
        error: null as string | null,
        lineCount,
      };
    } catch (err) {
      return {
        mode: 'json' as const,
        valid: false,
        error: err instanceof Error ? err.message : 'Invalid JSON syntax',
        lineCount,
      };
    }
  }, [trimmed, value]);

  const displaySource = isEmpty ? placeholder : value;
  const shouldHighlight = isEmpty ? looksLikeJson(placeholder) : looksLikeJson(value);

  const tokens = useMemo<JsonToken[]>(() => {
    if (!shouldHighlight) {
      return [{ kind: 'plain', text: displaySource }];
    }
    return tokenizeJson(displaySource);
  }, [displaySource, shouldHighlight]);

  const handleFormat = () => {
    if (!jsonMeta.valid) {
      return;
    }
    try {
      const pretty = JSON.stringify(JSON.parse(trimmed), null, 2);
      onChange(pretty);
      setFormattedFlash(true);
      window.setTimeout(() => setFormattedFlash(false), 1500);
    } catch {
      // No-op if JSON became invalid
    }
  };

  const handleCopy = async () => {
    if (!value) {
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab' && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = `${value.slice(0, start)}  ${value.slice(end)}`;
      onChange(next);
      window.requestAnimationFrame(() => {
        const el = activeRef.current;
        if (el) {
          el.selectionStart = start + 2;
          el.selectionEnd = start + 2;
        }
      });
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (value.trim().length > 0) {
      return;
    }
    const pasted = e.clipboardData.getData('text');
    const pastedTrimmed = pasted.trim();
    if (!looksLikeJson(pastedTrimmed)) {
      return;
    }
    try {
      const parsed = JSON.parse(pastedTrimmed);
      const pretty = JSON.stringify(parsed, null, 2);
      if (pretty !== pasted) {
        e.preventDefault();
        onChange(pretty);
      }
    } catch {
      // Allow raw paste so the user can edit invalid JSON
    }
  };

  return (
    <div
      className={
        isDark
          ? 'overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 transition-colors focus-within:border-zinc-600'
          : 'overflow-hidden rounded-xl border border-zinc-200 bg-white transition-colors focus-within:border-zinc-400'
      }
    >
      {/* Editor Toolbar */}
      <div
        className={
          isDark
            ? 'flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/90 bg-zinc-900/90 px-3.5 py-2'
            : 'flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 bg-zinc-50 px-3.5 py-2'
        }
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className={
              isDark
                ? 'rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[10px] font-medium text-zinc-200'
                : 'rounded-full bg-zinc-200/70 px-2 py-0.5 font-mono text-[10px] font-medium text-zinc-700'
            }
          >
            {jsonMeta.mode === 'text' ? 'TEXT' : 'JSON'}
          </span>

          {jsonMeta.mode === 'empty' ? (
            <span
              className={
                isDark
                  ? 'text-[11px] text-zinc-500'
                  : 'text-[11px] text-zinc-500'
              }
            >
              Paste JSON or plain text
            </span>
          ) : jsonMeta.mode === 'text' ? (
            <span
              className={
                isDark
                  ? 'font-mono text-[11px] text-zinc-400'
                  : 'font-mono text-[11px] text-zinc-500'
              }
            >
              Plain text · {jsonMeta.lineCount}{' '}
              {jsonMeta.lineCount === 1 ? 'line' : 'lines'}
            </span>
          ) : jsonMeta.valid ? (
            <span
              className={
                isDark
                  ? 'inline-flex items-center gap-1.5 font-mono text-[11px] text-emerald-400'
                  : 'inline-flex items-center gap-1.5 font-mono text-[11px] text-emerald-700'
              }
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <span>
                Valid JSON · {jsonMeta.lineCount}{' '}
                {jsonMeta.lineCount === 1 ? 'line' : 'lines'}
              </span>
            </span>
          ) : (
            <span
              className={
                isDark
                  ? 'inline-flex items-center gap-1.5 font-mono text-[11px] text-amber-400'
                  : 'inline-flex items-center gap-1.5 font-mono text-[11px] text-amber-700'
              }
            >
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              <span>Invalid JSON</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleFormat}
            disabled={!jsonMeta.valid}
            className={
              isDark
                ? 'inline-flex items-center gap-1.5 rounded-full border border-zinc-700/80 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer'
                : 'inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer'
            }
          >
            {formattedFlash ? (
              <>
                <Check
                  className={
                    isDark
                      ? 'h-3 w-3 text-emerald-400'
                      : 'h-3 w-3 text-emerald-600'
                  }
                />
                <span
                  className={isDark ? 'text-emerald-400' : 'text-emerald-700'}
                >
                  Formatted
                </span>
              </>
            ) : (
              <>
                <Braces className="h-3 w-3" />
                <span>Format</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleCopy()}
            disabled={isEmpty}
            className={
              isDark
                ? 'inline-flex items-center gap-1.5 rounded-full border border-zinc-700/80 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer'
                : 'inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer'
            }
          >
            {copied ? (
              <>
                <Check
                  className={
                    isDark
                      ? 'h-3 w-3 text-emerald-400'
                      : 'h-3 w-3 text-emerald-600'
                  }
                />
                <span
                  className={isDark ? 'text-emerald-400' : 'text-emerald-700'}
                >
                  Copied
                </span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Copy</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
            }
            className={
              isDark
                ? 'inline-flex items-center gap-1.5 rounded-full border border-zinc-700/80 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white cursor-pointer'
                : 'inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 cursor-pointer'
            }
          >
            {isDark ? (
              <>
                <Sun className="h-3 w-3" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3 w-3" />
                <span>Dark</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Synchronized Syntax-Highlighted Code Editor Surface */}
      <div
        className={
          isDark
            ? 'max-h-[420px] min-h-72 overflow-y-auto bg-zinc-950'
            : 'max-h-[420px] min-h-72 overflow-y-auto bg-zinc-50/40'
        }
      >
        <div className="relative grid min-h-72 w-full">
          <pre
            aria-hidden="true"
            className={`col-start-1 row-start-1 m-0 w-full p-4 font-mono text-xs leading-6 whitespace-pre-wrap break-words pointer-events-none [tab-size:2] ${
              isEmpty ? 'opacity-45' : ''
            }`}
          >
            {tokens.map((tok, idx) => (
              <span key={idx} className={tokenClassMap[tok.kind]}>
                {tok.text}
              </span>
            ))}
            {displaySource.endsWith('\n') ? '\u200b' : null}
          </pre>

          <textarea
            ref={activeRef}
            id={id}
            aria-label={ariaLabel}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            className={
              isDark
                ? 'col-start-1 row-start-1 m-0 h-full w-full resize-none overflow-hidden bg-transparent p-4 font-mono text-xs leading-6 whitespace-pre-wrap break-words text-transparent caret-white selection:bg-sky-400/25 focus:outline-none [tab-size:2]'
                : 'col-start-1 row-start-1 m-0 h-full w-full resize-none overflow-hidden bg-transparent p-4 font-mono text-xs leading-6 whitespace-pre-wrap break-words text-transparent caret-zinc-950 selection:bg-sky-500/20 focus:outline-none [tab-size:2]'
            }
          />
        </div>
      </div>

      {/* Live JSON Syntax Hint Footer */}
      {jsonMeta.mode === 'json' && !jsonMeta.valid && jsonMeta.error && (
        <div
          className={
            isDark
              ? 'border-t border-amber-900/60 bg-amber-950/40 px-4 py-2 font-mono text-[11px] text-amber-300'
              : 'border-t border-amber-200/80 bg-amber-50 px-4 py-2 font-mono text-[11px] text-amber-800'
          }
        >
          JSON syntax: {jsonMeta.error}
        </div>
      )}
    </div>
  );
}
