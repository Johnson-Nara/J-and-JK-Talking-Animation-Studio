import { useEffect, useState } from 'react';
import { Download, Film, Layers, AlertCircle } from 'lucide-react';
import { VideoUpload } from './components/VideoUpload';
import { AudioExtractor } from './components/AudioExtractor';
import { TranscriptionSection } from './components/TranscriptionSection';
import { DialogueCard } from './components/DialogueCard';
import {
  ExtractedAudioInfo,
  HealthResponse,
  TranscriptionResponse,
  UploadedVideoInfo,
  extractAudioFromVideo,
  fetchHealth,
  transcribeAudio,
  uploadReferenceVideo,
} from './services/api';

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [videoInfo, setVideoInfo] = useState<UploadedVideoInfo | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [audioInfo, setAudioInfo] = useState<ExtractedAudioInfo | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);

  const [transcription, setTranscription] = useState<TranscriptionResponse | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [transcribeError, setTranscribeError] = useState<string | null>(null);

  useEffect(() => {
    fetchHealth()
      .then(setHealth)
      .catch(() => setHealthError('Cannot reach backend server on /api/health.'));
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleSelectVideo = async (file: File) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const localUrl = URL.createObjectURL(file);
    setPreviewUrl(localUrl);
    setVideoInfo(null);
    setAudioInfo(null);
    setTranscription(null);
    setUploadError(null);
    setExtractError(null);
    setTranscribeError(null);
    setUploading(true);
    setUploadProgress(0);

    try {
      const info = await uploadReferenceVideo(file, setUploadProgress);
      setVideoInfo(info);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Video upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleExtractAudio = async () => {
    if (!videoInfo) return;
    setExtracting(true);
    setExtractError(null);
    setAudioInfo(null);
    setTranscription(null);
    setTranscribeError(null);

    try {
      const info = await extractAudioFromVideo(videoInfo.videoId);
      setAudioInfo(info);
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : 'Audio extraction failed.');
    } finally {
      setExtracting(false);
    }
  };

  const handleTranscribeAudio = async (language: 'auto' | 'ta' | 'en') => {
    if (!audioInfo) return;
    setTranscribing(true);
    setTranscribeError(null);

    try {
      const result = await transcribeAudio(audioInfo.audioId, { language });
      setTranscription(result);
    } catch (err) {
      setTranscribeError(err instanceof Error ? err.message : 'Transcription failed.');
    } finally {
      setTranscribing(false);
    }
  };

  const handleUpdateSegmentText = (segmentId: string, newText: string) => {
    setTranscription((prev) => {
      if (!prev) return prev;
      const updatedSegments = prev.segments.map((seg) =>
        seg.id === segmentId ? { ...seg, text: newText } : seg
      );
      return {
        ...prev,
        segments: updatedSegments,
        text: updatedSegments.map((s) => s.text.trim()).filter(Boolean).join(' '),
      };
    });
  };

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100">
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-6">
        {/* Minimal single-page header */}
        <header className="text-center space-y-2 pb-2">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-100">
            AI Dialogue Animation Studio
          </h1>
          <p className="text-sm text-slate-400">
            Upload Video → Extract Audio → Extract Dialogue → Upload Character Images → Animate → Merge → Download
          </p>
          <div className="pt-1 text-xs font-mono">
            {health ? (
              <span className={health.ffmpeg && health.ffprobe ? 'text-emerald-400' : 'text-amber-400'}>
                Backend Ready · FFmpeg: {health.ffmpeg ? 'OK' : 'Missing'} · FFprobe: {health.ffprobe ? 'OK' : 'Missing'} · {health.phase}
              </span>
            ) : healthError ? (
              <span className="inline-flex items-center gap-1 text-rose-400">
                <AlertCircle className="h-3.5 w-3.5" />
                {healthError}
              </span>
            ) : (
              <span className="text-slate-500">Checking backend &amp; FFmpeg...</span>
            )}
          </div>
        </header>

        {/* SECTION 1 — VIDEO UPLOAD */}
        <VideoUpload
          videoInfo={videoInfo}
          previewUrl={previewUrl}
          uploading={uploading}
          uploadProgress={uploadProgress}
          error={uploadError}
          onSelectFile={handleSelectVideo}
        />

        {/* SECTION 2 — EXTRACT AUDIO */}
        <AudioExtractor
          videoInfo={videoInfo}
          audioInfo={audioInfo}
          extracting={extracting}
          error={extractError}
          onExtract={handleExtractAudio}
        />

        {/* SECTION 3 — AUDIO TO TEXT (Phase 3) */}
        <TranscriptionSection
          audioInfo={audioInfo}
          transcription={transcription}
          transcribing={transcribing}
          error={transcribeError}
          whisperModelSize={health?.whisperModelSize}
          whisperDevice={health?.whisperDevice}
          whisperAvailable={health?.whisperAvailable}
          onTranscribe={handleTranscribeAudio}
          onUpdateSegmentText={handleUpdateSegmentText}
        />

        {/* SECTION 4 & 5 — INDIVIDUAL DIALOGUE CLIPS & IMAGE PROMPT */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
          <div>
            <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Section 4–6 · Phases 4–6 Structure Preview
            </span>
            <h2 className="text-xl font-bold text-slate-200 mt-0.5">Individual Dialogue Clips</h2>
            <p className="text-xs text-slate-400 mt-1">
              One dialogue line = one clip card. Once Phase 3 &amp; 4 are active, each extracted line will generate a card like this. You can already test prompt editing, copying, and manual PNG/JPG character upload below.
            </p>
          </div>

          <DialogueCard
            clipNumber={1}
            startTime="00:00.0"
            endTime="00:04.0"
            speaker="Speaker 1 (Template)"
            dialogue="(Example slot — real dialogue will appear here after Phase 3 transcription.)"
            defaultPrompt="2D cartoon character matching the original uploaded reference exactly. Preserve face shape, eyes, hairstyle, skin tone, clothing, and body proportions. Natural talking expression, medium shot, clean background."
          />
        </section>

        {/* SECTION 7 — MERGE CLIPS */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Section 7 · Phase 7 (Not Implemented Yet)
            </span>
            <h2 className="text-xl font-bold text-slate-200 mt-0.5">Merge Clips</h2>
            <p className="text-xs text-slate-400 mt-1">
              Joins all animated clips in dialogue order using FFmpeg (H.264 video + AAC audio MP4).
            </p>
          </div>
          <button
            type="button"
            disabled
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-5 py-2.5 text-sm font-semibold text-slate-400 opacity-60 cursor-not-allowed"
          >
            <Layers className="h-4 w-4" />
            MERGE CLIPS
          </button>
        </section>

        {/* SECTION 8 — DOWNLOAD FULL VIDEO */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Section 8 · Phase 7 (Not Implemented Yet)
            </span>
            <h2 className="text-xl font-bold text-slate-200 mt-0.5">Download Full Video</h2>
            <p className="text-xs text-slate-400 mt-1">
              Download the final merged MP4 preserving original aspect ratio (9:16, 16:9, or 1:1) and synced audio.
            </p>
          </div>
          <button
            type="button"
            disabled
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-5 py-2.5 text-sm font-semibold text-slate-400 opacity-60 cursor-not-allowed"
          >
            <Download className="h-4 w-4" />
            DOWNLOAD FULL VIDEO
          </button>
        </section>

        <footer className="text-center text-xs text-slate-500 pt-2 pb-6 inline-flex w-full items-center justify-center gap-1.5">
          <Film className="h-3.5 w-3.5" />
          Single-Page AI Dialogue Animation Workflow · Phases 1, 2 &amp; 3
        </footer>
      </main>
    </div>
  );
}
