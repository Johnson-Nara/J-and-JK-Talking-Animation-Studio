export interface HealthResponse {
  ok: boolean;
  ffmpeg: boolean;
  ffmpegVersion: string | null;
  ffprobe: boolean;
  ffprobeVersion: string | null;
  whisperAvailable?: boolean;
  whisperModelSize?: string;
  whisperDevice?: string;
  whisperComputeType?: string;
  maxUploadMb: number;
  phase: string;
}

export interface TranscriptionSegment {
  id: string;
  segmentNumber: number;
  start: number;
  end: number;
  text: string;
  language: string;
}

export interface TranscriptionResponse {
  audioId: string;
  language: string;
  languageProbability: number | null;
  durationSeconds: number | null;
  modelSize: string;
  device: string;
  computeType: string;
  text: string;
  segments: TranscriptionSegment[];
}

export interface UploadedVideoInfo {
  videoId: string;
  filename: string;
  sizeBytes: number;
  durationSeconds: number | null;
  width: number | null;
  height: number | null;
  hasAudio: boolean;
}

export interface ExtractedAudioInfo {
  audioId: string;
  filename: string;
  sizeBytes: number;
  durationSeconds: number | null;
  sampleRate: number;
  channels: number;
  playbackUrl: string;
  downloadUrl: string;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error('Backend health check failed.');
  return res.json();
}

export function uploadReferenceVideo(
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadedVideoInfo> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append('file', file);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(data as UploadedVideoInfo);
        } else {
          reject(new Error(data.error || data.detail || `Upload failed (HTTP ${xhr.status}).`));
        }
      } catch {
        reject(new Error(`Upload failed (HTTP ${xhr.status}).`));
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading video.'));
    xhr.send(formData);
  });
}

export async function extractAudioFromVideo(videoId: string): Promise<ExtractedAudioInfo> {
  const res = await fetch('/api/extract-audio', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ videoId }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || data.detail || `Audio extraction failed (HTTP ${res.status}).`);
  }
  return data as ExtractedAudioInfo;
}

export async function transcribeAudio(
  audioId: string,
  options?: { language?: 'auto' | 'ta' | 'en'; modelSize?: string }
): Promise<TranscriptionResponse> {
  const res = await fetch('/api/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audioId,
      language: options?.language ?? 'auto',
      modelSize: options?.modelSize,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || data.detail || `Transcription failed (HTTP ${res.status}).`);
  }
  return data as TranscriptionResponse;
}
