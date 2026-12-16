import { AudioLines, Download, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { ExtractedAudioInfo, UploadedVideoInfo } from '../services/api';

interface AudioExtractorProps {
  videoInfo: UploadedVideoInfo | null;
  audioInfo: ExtractedAudioInfo | null;
  extracting: boolean;
  error: string | null;
  onExtract: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AudioExtractor({
  videoInfo,
  audioInfo,
  extracting,
  error,
  onExtract,
}: AudioExtractorProps) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-semibold tracking-wider text-amber-400 uppercase">
            Section 2 · Active (FFmpeg)
          </span>
          <h2 className="text-xl font-bold text-slate-100 mt-0.5">Extract Audio</h2>
          <p className="text-xs text-slate-400 mt-1">
            Extracts real uncompressed WAV audio (16 kHz mono PCM) using FFmpeg while preserving
            original timing.
          </p>
        </div>

        <button
          type="button"
          disabled={!videoInfo || extracting || videoInfo.hasAudio === false}
          onClick={onExtract}
          className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
        >
          {extracting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <AudioLines className="h-4 w-4" />
          )}
          {extracting ? 'Extracting Audio...' : 'EXTRACT AUDIO'}
        </button>
      </div>

      {videoInfo && !videoInfo.hasAudio && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>The uploaded video has no audio track detected by FFprobe.</span>
        </div>
      )}

      {extracting && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin shrink-0" />
          <span>Running FFmpeg on the backend to extract WAV audio...</span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {audioInfo && (
        <div className="rounded-xl border border-emerald-500/30 bg-slate-950/80 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>WAV extracted successfully: {audioInfo.filename}</span>
            </div>
            <a
              href={audioInfo.downloadUrl}
              download={audioInfo.filename}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              <Download className="h-3.5 w-3.5" />
              Download WAV
            </a>
          </div>

          <audio src={audioInfo.playbackUrl} controls className="w-full h-10" />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
              <div className="text-slate-400">Duration</div>
              <div className="font-mono text-slate-100 mt-0.5">
                {audioInfo.durationSeconds !== null ? `${audioInfo.durationSeconds}s` : '—'}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
              <div className="text-slate-400">Size</div>
              <div className="font-mono text-slate-100 mt-0.5">
                {formatBytes(audioInfo.sizeBytes)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
              <div className="text-slate-400">Sample Rate</div>
              <div className="font-mono text-slate-100 mt-0.5">{audioInfo.sampleRate} Hz</div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
              <div className="text-slate-400">Channels</div>
              <div className="font-mono text-slate-100 mt-0.5">
                {audioInfo.channels === 1 ? 'Mono' : `${audioInfo.channels} ch`}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
