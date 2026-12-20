import { useMemo, useState } from 'react';
import { Check, Copy, Moon, Sun } from 'lucide-react';

export interface PythonCodeBlockProps {
  code: string;
  filePath: string;
}

type TokenKind =
  | 'comment'
  | 'keyword'
  | 'string'
  | 'decorator'
  | 'number'
  | 'type'
  | 'function'
  | 'kwarg'
  | 'plain';

interface Token {
  kind: TokenKind;
  text: string;
}

const PYTHON_KEYWORDS = new Set([
  'def',
  'async',
  'await',
  'class',
  'return',
  'from',
  'import',
  'as',
  'if',
  'elif',
  'else',
  'for',
  'in',
  'with',
  'try',
  'except',
  'raise',
  'pass',
  'yield',
  'lambda',
  'and',
  'or',
  'not',
  'is',
  'True',
  'False',
  'None',
]);

const PYTHON_TYPES = new Set([
  'LlmAgent',
  'ParallelAgent',
  'SequentialAgent',
  'App',
  'ResumabilityConfig',
  'BaseModel',
  'BasePlugin',
  'CallbackContext',
  'LlmRequest',
  'LlmResponse',
  'Field',
  'ToolContext',
  'Gemini',
  'ValidationError',
  'ToolErrorRecovery',
  'str',
  'int',
  'float',
  'bool',
  'dict',
  'list',
  'Any',
  'Optional',
]);

const LIGHT_TOKEN_CLASS: Record<TokenKind, string> = {
  comment: 'text-zinc-400 italic',
  keyword: 'text-violet-700 font-medium',
  string: 'text-emerald-700',
  decorator: 'text-amber-700',
  number: 'text-amber-700',
  type: 'text-sky-700 font-medium',
  function: 'text-blue-700',
  kwarg: 'text-zinc-950 font-medium',
  plain: 'text-zinc-800',
};

const DARK_TOKEN_CLASS: Record<TokenKind, string> = {
  comment: 'text-zinc-500 italic',
  keyword: 'text-violet-400 font-medium',
  string: 'text-emerald-400',
  decorator: 'text-amber-300',
  number: 'text-amber-300',
  type: 'text-sky-400 font-medium',
  function: 'text-blue-400',
  kwarg: 'text-zinc-200',
  plain: 'text-zinc-100',
};

function tokenizePythonLines(source: string): Token[][] {
  const rawLines = source.replace(/\r\n/g, '\n').split('\n');
  const tokenizedLines: Token[][] = [];
  let activeTripleQuote: '"""' | "'''" | null = null;

  for (const line of rawLines) {
    const tokens: Token[] = [];
    let i = 0;
    let expectNameFor: 'def' | 'class' | null = null;

    while (i < line.length) {
      if (activeTripleQuote) {
        const closeIdx = line.indexOf(activeTripleQuote, i);
        if (closeIdx === -1) {
          tokens.push({ kind: 'string', text: line.slice(i) });
          i = line.length;
        } else {
          const endIdx = closeIdx + 3;
          tokens.push({ kind: 'string', text: line.slice(i, endIdx) });
          activeTripleQuote = null;
          i = endIdx;
        }
        continue;
      }

      const ch = line[i];

      if (ch === ' ' || ch === '\t') {
        let j = i + 1;
        while (j < line.length && (line[j] === ' ' || line[j] === '\t')) {
          j += 1;
        }
        tokens.push({ kind: 'plain', text: line.slice(i, j) });
        i = j;
        continue;
      }

      if (ch === '#') {
        tokens.push({ kind: 'comment', text: line.slice(i) });
        break;
      }

      // Optional string prefix (f, r, b, u, fr, rf) followed by quote
      const prefixMatch = line
        .slice(i)
        .match(/^([fFrRbBuU]{1,2})("""|'''|"|')/);
      if (prefixMatch) {
        const prefixLen = prefixMatch[1].length;
        const quote = prefixMatch[2];
        if (quote === '"""' || quote === "'''") {
          const start = i;
          const bodyStart = i + prefixLen + 3;
          const closeIdx = line.indexOf(quote, bodyStart);
          if (closeIdx === -1) {
            tokens.push({ kind: 'string', text: line.slice(start) });
            activeTripleQuote = quote;
            i = line.length;
          } else {
            tokens.push({ kind: 'string', text: line.slice(start, closeIdx + 3) });
            i = closeIdx + 3;
          }
          expectNameFor = null;
          continue;
        }
      }

      if (line.startsWith('"""', i) || line.startsWith("'''", i)) {
        const quote = line.slice(i, i + 3) as '"""' | "'''";
        const closeIdx = line.indexOf(quote, i + 3);
        if (closeIdx === -1) {
          tokens.push({ kind: 'string', text: line.slice(i) });
          activeTripleQuote = quote;
          i = line.length;
        } else {
          tokens.push({ kind: 'string', text: line.slice(i, closeIdx + 3) });
          i = closeIdx + 3;
        }
        expectNameFor = null;
        continue;
      }

      if (
        ch === '"' ||
        ch === "'" ||
        (prefixMatch && (prefixMatch[2] === '"' || prefixMatch[2] === "'"))
      ) {
        const prefixLen = prefixMatch ? prefixMatch[1].length : 0;
        const quoteChar = prefixMatch ? prefixMatch[2] : ch;
        let j = i + prefixLen + 1;
        while (j < line.length) {
          if (line[j] === '\\') {
            j += 2;
            continue;
          }
          if (line[j] === quoteChar) {
            j += 1;
            break;
          }
          j += 1;
        }
        tokens.push({ kind: 'string', text: line.slice(i, j) });
        i = j;
        expectNameFor = null;
        continue;
      }

      if (ch === '@') {
        const decMatch = line.slice(i).match(/^@[A-Za-z_][A-Za-z0-9_.]*/);
        if (decMatch) {
          tokens.push({ kind: 'decorator', text: decMatch[0] });
          i += decMatch[0].length;
          expectNameFor = null;
          continue;
        }
      }

      if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_]/.test(line[i - 1]))) {
        const numMatch = line.slice(i).match(/^\d+(?:_\d+)*(?:\.\d+)?/);
        if (numMatch) {
          tokens.push({ kind: 'number', text: numMatch[0] });
          i += numMatch[0].length;
          expectNameFor = null;
          continue;
        }
      }

      if (/[A-Za-z_]/.test(ch)) {
        const idMatch = line.slice(i).match(/^[A-Za-z_][A-Za-z0-9_]*/);
        if (idMatch) {
          const word = idMatch[0];
          const afterIdx = i + word.length;
          let lookahead = afterIdx;
          while (lookahead < line.length && line[lookahead] === ' ') {
            lookahead += 1;
          }

          let kind: TokenKind = 'plain';
          if (expectNameFor === 'def') {
            kind = 'function';
            expectNameFor = null;
          } else if (expectNameFor === 'class') {
            kind = 'type';
            expectNameFor = null;
          } else if (PYTHON_KEYWORDS.has(word)) {
            kind = 'keyword';
            if (word === 'def' || word === 'class') {
              expectNameFor = word;
            }
          } else if (PYTHON_TYPES.has(word) || /^[A-Z][A-Za-z0-9_]*$/.test(word)) {
            kind = 'type';
          } else if (line[lookahead] === '(') {
            kind = 'function';
          } else if (line[afterIdx] === '=' && line[afterIdx + 1] !== '=') {
            kind = 'kwarg';
          }

          tokens.push({ kind, text: word });
          i = afterIdx;
          continue;
        }
      }

      tokens.push({ kind: 'plain', text: ch });
      i += 1;
      if (ch !== ' ') {
        expectNameFor = null;
      }
    }

    tokenizedLines.push(tokens);
  }

  return tokenizedLines;
}

export function PythonCodeBlock({ code, filePath }: PythonCodeBlockProps) {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [copied, setCopied] = useState(false);
  const lines = useMemo(() => tokenizePythonLines(code), [code]);
  const isDark = theme === 'dark';
  const tokenClassMap = isDark ? DARK_TOKEN_CLASS : LIGHT_TOKEN_CLASS;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className={isDark ? 'bg-zinc-950 text-zinc-100' : 'bg-white'}>
      <div
        className={
          isDark
            ? 'flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-zinc-800/80 bg-zinc-900/90'
            : 'flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-zinc-100 bg-white'
        }
      >
        <div className="flex items-center gap-2 min-w-0">
          <code
            className={
              isDark
                ? 'font-mono text-[11px] text-zinc-300 truncate'
                : 'font-mono text-[11px] text-zinc-600 truncate'
            }
          >
            {filePath}
          </code>
          <span
            className={
              isDark
                ? 'px-2 py-0.5 rounded-full bg-zinc-800 text-[10px] font-mono text-zinc-300 shrink-0'
                : 'px-2 py-0.5 rounded-full bg-zinc-100 text-[10px] font-mono text-zinc-600 shrink-0'
            }
          >
            Python
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            className={
              isDark
                ? 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-zinc-700/80 bg-zinc-900 text-[11px] font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors cursor-pointer'
                : 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-zinc-200 bg-white text-[11px] font-medium text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950 transition-colors cursor-pointer'
            }
          >
            {isDark ? (
              <>
                <Sun className="h-3.5 w-3.5" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5" />
                <span>Dark</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleCopy()}
            className={
              isDark
                ? 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-zinc-700/80 bg-zinc-900 text-[11px] font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors cursor-pointer'
                : 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-zinc-200 bg-white text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950 transition-colors cursor-pointer'
            }
          >
            {copied ? (
              <>
                <Check
                  className={
                    isDark
                      ? 'w-3.5 h-3.5 text-emerald-400'
                      : 'w-3.5 h-3.5 text-emerald-600'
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
                <Copy
                  className={
                    isDark
                      ? 'w-3.5 h-3.5 text-zinc-400'
                      : 'w-3.5 h-3.5 text-zinc-500'
                  }
                />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div
        className={
          isDark
            ? 'max-h-[560px] overflow-auto bg-zinc-950 text-zinc-100 py-3 font-mono text-xs leading-6'
            : 'max-h-[560px] overflow-auto bg-zinc-50/70 py-3 font-mono text-xs leading-6'
        }
      >
        <div className="min-w-max">
          {lines.map((lineTokens, lineIdx) => (
            <div
              key={lineIdx}
              className={
                isDark
                  ? 'flex px-2 hover:bg-zinc-900/70'
                  : 'flex px-2 hover:bg-zinc-100/60'
              }
            >
              <span
                className={
                  isDark
                    ? 'w-10 shrink-0 select-none pr-4 text-right text-zinc-600'
                    : 'w-10 shrink-0 select-none pr-4 text-right text-zinc-400'
                }
              >
                {lineIdx + 1}
              </span>
              <span className="whitespace-pre pr-4">
                {lineTokens.length > 0 ? (
                  lineTokens.map((tok, tokIdx) => (
                    <span key={tokIdx} className={tokenClassMap[tok.kind]}>
                      {tok.text}
                    </span>
                  ))
                ) : (
                  ' '
                )}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
