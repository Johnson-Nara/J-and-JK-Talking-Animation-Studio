import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  FileText,
  Languages,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import type {
  ExtractedAudioInfo,
  TranscriptionResponse,
  TranscriptionSegment,
} from '../services/api';

interface TranscriptionSectionProps {
  audioInfo: ExtractedAudioInfo | null;
  transcription: TranscriptionResponse | null;
  transcribing: boolean;
  error: string | null;
  whisperModelSize?: string;
  whisperDevice?: string;
  whisperAvailable?: boolean;
  onTranscribe: (language: 'auto' | 'ta' | 'en') => void;
  onUpdateSegmentText: (segmentId: string, newText: string) => void;
}

function formatTimestamp(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds >= 0 ? seconds : 0;
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const hundredths = Math.round((safe - Math.floor(safe)) * 100);
  const adjSecs = hundredths === 100 ? secs + 1 : secs;
  const adjHundredths = hundredths === 100 ? 0 : hundredths;
  return `${String(mins).padStart(2, '0')}:${String(adjSecs).padStart(2, '0')}.${String(adjHundredths).padStart(2, '0')}`;
}

function formatLanguageLabel(code: string): string {
  const normalized = (code || '').toLowerCase();
  if (normalized === 'ta') return 'Tamil (ta)';
  if (normalized === 'en') return 'English (en)';
  if (!normalized || normalized === 'unknown') return 'Unknown';
  return normalized;
}

export function TranscriptionSection({
  audioInfo,
  transcription,
  transcribing,
  error,
  whisperModelSize = 'base',
  whisperDevice = 'cpu',
  whisperAvailable,
  onTranscribe,
  onUpdateSegmentText,
}: TranscriptionSectionProps) {
  const [language, setLanguage] = useState<'auto' | 'ta' | 'en'>('auto');
  const [copiedAll, setCopiedAll] = useState(false);

  const canTranscribe = Boolean(audioInfo) && !transcribing;

  const handleCopyAll = async () => {
    if (!transcription || transcription.segments.length === 0) return;
    const textBlock = transcription.segments
      .map(
        (seg: TranscriptionSegment) =>
          `${formatTimestamp(seg.start)} - ${formatTimestamp(seg.end)}\n${seg.text}`
      )
      .join('\n\n');

    try {
      await navigator.clipboard.writeText(textBlock);
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 1800);
    } catch {
      // Clipboard API may be blocked in restricted iframes.
    }
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-semibold tracking-wider text-indigo-400 uppercase">
            Section 3 · Phase 3 (faster-whisper · {whisperModelSize} · {whisperDevice.toUpperCase()})
          </span>
          <h2 className="text-xl font-bold text-slate-100">Extract Dialogue</h2>
          <p className="text-xs text-slate-400">
            Automatically detects Tamil and English speech from the extracted WAV file on CPU with timestamps and manual text editing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-300">
            <Languages className="h-3.5 w-3.5 text-slate-400" />
            <select
              aria-label="Transcription language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as 'auto' | 'ta' | 'en')}
              disabled={transcribing}
              className="bg-transparent text-xs text-slate-100 focus:outline-none cursor-pointer"
            >
              <option value="auto" className="bg-slate-900">Auto-detect (Tamil / English)</option>
              <option value="ta" className="bg-slate-900">Tamil (ta)</option>
              <option value="en" className="bg-slate-900">English (en)</option>
            </select>
          </label>

          <button
            type="button"
            disabled={!canTranscribe}
            onClick={() => onTranscribe(language)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {transcribing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Transcribing...
              </>
            ) : transcription ? (
              <>
                <RotateCcw className="h-4 w-4" />
                Transcribe Again
              </>
            ) : (
              <>
                <FileText className="h-4 w-4" />
                Transcribe Audio
              </>
            )}
          </button>
        </div>
      </div>

      {!audioInfo && (
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-xs text-slate-400">
          Extract audio in Section 2 first to enable speech-to-text transcription.
        </div>
      )}

      {audioInfo && whisperAvailable === false && !transcribing && !error && !transcription && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 px-4 py-3 text-xs text-amber-200">
          FastAPI Whisper backend was not detected at startup. Make sure the Python backend is running with <code className="font-mono text-amber-100">faster-whisper</code> installed before clicking <strong>Transcribe Audio</strong>.
        </div>
      )}

      {transcribing && (
        <div className="rounded-xl border border-indigo-500/30 bg-indigo-950/30 p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-medium text-indigo-200">
            <Loader2 className="h-4 w-4 animate-spin" />
            Running faster-whisper on CPU ({whisperModelSize}, int8)...
          </div>
          <p className="text-xs text-indigo-300/80">
            On the first run, the lightweight Whisper model (~145 MB for <code className="font-mono">base</code>) downloads once into local storage. Subsequent transcriptions reuse the cached model in RAM.
          </p>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-4 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm text-rose-200 min-w-0 flex-1">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
            <p className="break-words">{error}</p>
          </div>
          {audioInfo && (
            <button
              type="button"
              onClick={() => onTranscribe(language)}
              disabled={transcribing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-900/50 px-3 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-800/60"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry
            </button>
          )}
        </div>
      )}

      {transcription && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-300">
              <span>
                Detected language:{' '}
                <strong className="text-emerald-400">{formatLanguageLabel(transcription.language)}</strong>
                {transcription.languageProbability !== null && (
                  <span className="text-slate-400">
                    {' '}({Math.round(transcription.languageProbability * 100)}%)
                  </span>
                )}
              </span>
              <span>
                Segments: <strong className="text-slate-100">{transcription.segments.length}</strong>
              </span>
              <span>
                Model: <strong className="font-mono text-slate-200">{transcription.modelSize}</strong> ({transcription.device}/{transcription.computeType})
              </span>
            </div>

            {transcription.segments.length > 0 && (
              <button
                type="button"
                onClick={handleCopyAll}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
              >
                {copiedAll ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Transcript
                  </>
                )}
              </button>
            )}
          </div>

          {transcription.segments.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-sm text-slate-300">
              No spoken dialogue was detected in this audio file. If the audio is very quiet or contains only background music, try selecting Tamil or English explicitly and retrying.
            </div>
          ) : (
            <div className="space-y-3">
              {transcription.segments.map((segment) => (
                <div
                  key={segment.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-indigo-300">
                        Segment #{segment.segmentNumber}
                      </span>
                      <span className="font-mono text-slate-400">
                        {formatTimestamp(segment.start)} – {formatTimestamp(segment.end)}
                      </span>
                    </div>
                    <span className="font-mono text-emerald-400">
                      {formatLanguageLabel(segment.language)}
                    </span>
                  </div>

                  <textarea
                    rows={2}
                    lang={segment.language}
                    value={segment.text}
                    onChange={(e) => onUpdateSegmentText(segment.id, e.target.value)}
                    aria-label={`Segment ${segment.segmentNumber} dialogue text`}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm leading-relaxed text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    placeholder="Edit recognized dialogue..."
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
