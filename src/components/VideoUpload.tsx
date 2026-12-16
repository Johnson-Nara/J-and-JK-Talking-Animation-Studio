import { useRef, useState } from 'react';
import { Upload, Film, RefreshCw, AlertCircle, Loader2 } from 'lucide-react';
import { UploadedVideoInfo } from '../services/api';

interface VideoUploadProps {
  videoInfo: UploadedVideoInfo | null;
  previewUrl: string | null;
  uploading: boolean;
  uploadProgress: number;
  error: string | null;
  onSelectFile: (file: File) => void;
}

const ALLOWED_EXTS = ['.mp4', '.mov', '.webm', '.mkv'];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDuration(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return '—';
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1).padStart(4, '0');
  return m > 0 ? `${m}m ${s}s` : `${sec.toFixed(1)}s`;
}

export function VideoUpload({
  videoInfo,
  previewUrl,
  uploading,
  uploadProgress,
  error,
  onSelectFile,
}: VideoUploadProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const ext = file.name.toLowerCase().slice(file.name.lastIndexOf('.'));
    if (!ALLOWED_EXTS.includes(ext)) {
      alert('Unsupported format. Please select an MP4, MOV, WebM, or MKV video.');
      return;
    }
    onSelectFile(file);
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-semibold tracking-wider text-amber-400 uppercase">
            Section 1 · Active
          </span>
          <h2 className="text-xl font-bold text-slate-100 mt-0.5">Upload Reference Video</h2>
        </div>

        {videoInfo && (
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Replace Video
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept=".mp4,.mov,.webm,.mkv,video/mp4,video/quicktime,video/webm,video/x-matroska"
        className="hidden"
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {!previewUrl ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFile(e.dataTransfer.files?.[0]);
          }}
          className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed py-12 px-4 text-center transition-colors ${
            dragging
              ? 'border-amber-400 bg-amber-500/10'
              : 'border-slate-700 bg-slate-950/70 hover:border-slate-500'
          }`}
        >
          <Upload className="h-9 w-9 text-amber-400 mb-3" />
          <p className="text-sm font-medium text-slate-200">
            Drag and drop your reference video here
          </p>
          <p className="text-xs text-slate-400 mt-1">Supports MP4, MOV, WebM, and MKV</p>
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 cursor-pointer disabled:opacity-50"
          >
            <Film className="h-4 w-4" />
            Browse Files
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-xl border border-slate-800 bg-black flex justify-center">
            <video
              src={previewUrl}
              controls
              className="max-h-[420px] w-auto object-contain"
            />
          </div>

          {videoInfo && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-3">
                <div className="text-slate-400">Filename</div>
                <div className="mt-1 font-medium text-slate-100 truncate" title={videoInfo.filename}>
                  {videoInfo.filename}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-3">
                <div className="text-slate-400">File Size</div>
                <div className="mt-1 font-mono font-medium text-slate-100">
                  {formatBytes(videoInfo.sizeBytes)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-3">
                <div className="text-slate-400">Duration</div>
                <div className="mt-1 font-mono font-medium text-slate-100">
                  {formatDuration(videoInfo.durationSeconds)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-3">
                <div className="text-slate-400">Dimensions</div>
                <div className="mt-1 font-mono font-medium text-slate-100">
                  {videoInfo.width && videoInfo.height
                    ? `${videoInfo.width} × ${videoInfo.height}`
                    : '—'}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {uploading && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-amber-300">
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Uploading and inspecting video with FFprobe...
            </span>
            <span className="font-mono">{uploadProgress}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-amber-500 transition-all duration-150"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
    </section>
  );
}
