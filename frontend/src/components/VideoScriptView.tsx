import { useMemo, useState } from 'react';
import { Check, Copy, Eye, EyeOff, Play, Printer, Type } from 'lucide-react';

export interface VideoScriptBeat {
  id: string;
  time: string;
  range: string;
  shortTitle: string;
  title: string;
  pillar?: string;
  onScreenSteps: string[];
  spoken: string[];
}

export interface VideoScriptViewProps {
  appName: string;
  subtitle: string;
  tip: string;
  beats: VideoScriptBeat[];
}

export function VideoScriptView({
  appName,
  subtitle,
  tip,
  beats,
}: VideoScriptViewProps) {
  const [showDirections, setShowDirections] = useState(true);
  const [largeText, setLargeText] = useState(false);
  const [copied, setCopied] = useState(false);

  const { wordCount, estMinutes } = useMemo(() => {
    const allSpoken = beats.flatMap((b) => b.spoken).join(' ');
    const words = allSpoken.trim().split(/\s+/).filter(Boolean).length;
    const mins = Math.max(1, Math.round(words / 135));
    return { wordCount: words, estMinutes: mins };
  }, [beats]);

  const handleCopyTalkTrack = async () => {
    const text = beats
      .map((beat) => `[${beat.range}] ${beat.title}\n\n${beat.spoken.join('\n\n')}`)
      .join('\n\n---\n\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      {/* Header & Metadata */}
      <header className="space-y-4 border-b border-zinc-100 pb-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950">
            {appName}: 5-Minute Walkthrough
          </h1>
          <p className="text-sm leading-relaxed text-zinc-500">{subtitle}</p>
        </div>

        {/* Metadata Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700">
            Paul Kamau (@paulyGoogle)
          </span>
          <span className="inline-flex items-center rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-600">
            All 5 Evaluation Criteria
          </span>
          <span className="inline-flex items-center rounded-full bg-zinc-100 px-3 py-1 font-mono text-xs text-zinc-600 tabular-nums">
            ~{estMinutes} min · {wordCount.toLocaleString()} words
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Demo Mode or Live Gemini
          </span>
        </div>

        {/* Presenter Controls Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowDirections((prev) => !prev)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-zinc-950"
            >
              {showDirections ? (
                <EyeOff className="h-3.5 w-3.5 text-zinc-500" />
              ) : (
                <Eye className="h-3.5 w-3.5 text-zinc-500" />
              )}
              <span>{showDirections ? 'Hide directions' : 'Show directions'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyTalkTrack()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-zinc-950"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-zinc-500" />
              )}
              <span>{copied ? 'Copied talk track' : 'Copy talk track'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-zinc-950"
            >
              <Printer className="h-3.5 w-3.5 text-zinc-500" />
              <span>Print</span>
            </button>
          </div>

          {/* Teleprompter Text Size Switch */}
          <div
            role="group"
            aria-label="Reading text size"
            className="inline-flex items-center gap-0.5 rounded-full border border-zinc-200 bg-zinc-50 p-0.5"
          >
            <button
              type="button"
              onClick={() => setLargeText(false)}
              className={
                !largeText
                  ? 'inline-flex cursor-pointer items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-semibold text-zinc-950 shadow-2xs'
                  : 'inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-950'
              }
            >
              <Type className="h-3 w-3" />
              <span>Normal</span>
            </button>
            <button
              type="button"
              onClick={() => setLargeText(true)}
              className={
                largeText
                  ? 'inline-flex cursor-pointer items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-semibold text-zinc-950 shadow-2xs'
                  : 'inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-950'
              }
            >
              <Type className="h-3.5 w-3.5" />
              <span>Teleprompter</span>
            </button>
          </div>
        </div>
      </header>

      {/* Cue Legend Bar */}
      {showDirections && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/70 bg-zinc-50/70 px-4 py-2.5 text-xs text-zinc-500">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200/80 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-zinc-700 uppercase">
              <Play className="h-2.5 w-2.5 fill-current" />
              <span>On Screen</span>
            </span>
            <span>marks a stage direction. Read everything else aloud.</span>
          </div>
          <span className="text-[11px] text-zinc-400">{tip}</span>
        </div>
      )}

      {/* Timed Script Beats */}
      <div className="divide-y divide-zinc-100">
        {beats.map((beat) => (
          <section
            key={beat.id}
            id={beat.id}
            className="scroll-mt-24 space-y-5 py-8 first:pt-2"
          >
            {/* Beat Header */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center rounded-full bg-zinc-100 px-3 py-1 font-mono text-xs font-semibold text-zinc-700 tabular-nums">
                  {beat.range}
                </span>
                <h2 className="text-xl font-semibold tracking-tight text-zinc-950">
                  {beat.title}
                </h2>
              </div>

              {beat.pillar && (
                <span className="inline-flex items-center rounded-full bg-zinc-100/80 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600">
                  {beat.pillar}
                </span>
              )}
            </div>

            {/* Stage Directions Cue Box */}
            {showDirections && beat.onScreenSteps.length > 0 && (
              <div className="flex items-start gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/80 px-4 py-3.5">
                <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md border border-zinc-200/80 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-zinc-600 uppercase">
                  <Play className="h-2.5 w-2.5 fill-current" />
                  <span>On Screen</span>
                </span>
                {beat.onScreenSteps.length === 1 ? (
                  <p className="text-[13.5px] italic leading-relaxed text-zinc-600">
                    {beat.onScreenSteps[0]}
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-[13.5px] italic leading-relaxed text-zinc-600">
                    {beat.onScreenSteps.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="not-italic text-zinc-400">→</span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Spoken Script Paragraphs (Clean, Breathable, Zero Clutter) */}
            <div className="space-y-4">
              {beat.spoken.map((paragraph, idx) => (
                <p
                  key={idx}
                  className={
                    largeText
                      ? 'text-[20px] leading-[1.9] font-normal text-zinc-900'
                      : 'text-[17px] leading-[1.85] font-normal text-zinc-900'
                  }
                >
                  {paragraph}
                </p>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
