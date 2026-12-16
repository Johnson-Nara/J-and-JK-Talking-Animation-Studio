import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const FASTAPI_URL = (process.env.FASTAPI_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const STORAGE_ROOT = path.resolve(__dirname, 'storage');
const UPLOADS_DIR = path.join(STORAGE_ROOT, 'uploads');
const AUDIO_DIR = path.join(STORAGE_ROOT, 'audio');
const IMAGES_DIR = path.join(STORAGE_ROOT, 'images');
const CLIPS_DIR = path.join(STORAGE_ROOT, 'clips');
const EXPORTS_DIR = path.join(STORAGE_ROOT, 'exports');

for (const dir of [UPLOADS_DIR, AUDIO_DIR, IMAGES_DIR, CLIPS_DIR, EXPORTS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

const ALLOWED_VIDEO_EXTS = new Set(['.mp4', '.mov', '.webm', '.mkv']);
const MAX_UPLOAD_BYTES = (Number(process.env.MAX_UPLOAD_MB) || 200) * 1024 * 1024;
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;
const PROCESSING_TIMEOUT_MS = 120_000;

interface VideoMeta {
  id: string;
  originalName: string;
  storedPath: string;
  sizeBytes: number;
  mimeType: string;
  durationSeconds: number | null;
  width: number | null;
  height: number | null;
  hasAudio: boolean;
  createdAt: string;
}

interface AudioMeta {
  id: string;
  videoId: string;
  filename: string;
  storedPath: string;
  sizeBytes: number;
  durationSeconds: number | null;
  sampleRate: number;
  channels: number;
  createdAt: string;
}

const videoRegistry = new Map<string, VideoMeta>();
const audioRegistry = new Map<string, AudioMeta>();

function sanitizeFilename(name: string): string {
  return path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'video.mp4';
}

function resolveInside(baseDir: string, filename: string): string | null {
  const resolved = path.resolve(baseDir, filename);
  if (!resolved.startsWith(baseDir + path.sep)) return null;
  return resolved;
}

async function probeMedia(filePath: string): Promise<{
  durationSeconds: number | null;
  width: number | null;
  height: number | null;
  hasAudio: boolean;
}> {
  const { stdout } = await execFileAsync(
    'ffprobe',
    ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', filePath],
    { timeout: 30_000 }
  );
  const info = JSON.parse(stdout || '{}');
  const streams: Array<Record<string, unknown>> = Array.isArray(info.streams) ? info.streams : [];
  const videoStream = streams.find((s) => s.codec_type === 'video');
  const audioStream = streams.find((s) => s.codec_type === 'audio');
  const durationRaw = Number(info.format?.duration);

  return {
    durationSeconds: Number.isFinite(durationRaw) ? Number(durationRaw.toFixed(2)) : null,
    width: typeof videoStream?.width === 'number' ? videoStream.width : null,
    height: typeof videoStream?.height === 'number' ? videoStream.height : null,
    hasAudio: Boolean(audioStream),
  };
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeBase = path.basename(sanitizeFilename(file.originalname), ext);
    const id = `vid_${crypto.randomBytes(6).toString('hex')}`;
    cb(null, `${id}_${safeBase}${ext}`);
  },
});

const uploadVideo = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_VIDEO_EXTS.has(ext)) {
      cb(new Error('Unsupported video format. Allowed: MP4, MOV, WebM, MKV.'));
      return;
    }
    cb(null, true);
  },
});

async function checkBinary(name: string): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(name, ['-version'], { timeout: 5_000 });
    return (stdout || '').split('\n')[0]?.trim() || 'available';
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', async (_req, res) => {
    const [ffmpegVer, ffprobeVer] = await Promise.all([
      checkBinary('ffmpeg'),
      checkBinary('ffprobe'),
    ]);

    let whisperAvailable = false;
    let whisperModelSize = 'base';
    let whisperDevice = 'cpu';
    let whisperComputeType = 'int8';

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1200);
      const fastApiRes = await fetch(`${FASTAPI_URL}/api/health`, { signal: controller.signal });
      clearTimeout(timer);
      if (fastApiRes.ok) {
        const fastApiHealth = (await fastApiRes.json()) as Record<string, unknown>;
        whisperAvailable = Boolean(fastApiHealth.whisperAvailable);
        if (typeof fastApiHealth.whisperModelSize === 'string') {
          whisperModelSize = fastApiHealth.whisperModelSize;
        }
        if (typeof fastApiHealth.whisperDevice === 'string') {
          whisperDevice = fastApiHealth.whisperDevice;
        }
        if (typeof fastApiHealth.whisperComputeType === 'string') {
          whisperComputeType = fastApiHealth.whisperComputeType;
        }
      }
    } catch {
      // FastAPI backend not running on FASTAPI_URL; leave whisperAvailable = false.
    }

    res.json({
      ok: true,
      ffmpeg: Boolean(ffmpegVer),
      ffmpegVersion: ffmpegVer,
      ffprobe: Boolean(ffprobeVer),
      ffprobeVersion: ffprobeVer,
      whisperAvailable,
      whisperModelSize,
      whisperDevice,
      whisperComputeType,
      maxUploadMb: Math.round(MAX_UPLOAD_BYTES / (1024 * 1024)),
      phase: 'Phases 1, 2 & 3 Active',
    });
  });

  app.post('/api/upload', (req, res) => {
    uploadVideo.single('file')(req, res, async (err: unknown) => {
      if (err) {
        const msg = err instanceof Error ? err.message : 'Upload failed.';
        res.status(400).json({ error: msg });
        return;
      }

      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No video file provided.' });
        return;
      }

      const id = file.filename.split('_').slice(0, 2).join('_');
      try {
        const probed = await probeMedia(file.path);
        const meta: VideoMeta = {
          id,
          originalName: sanitizeFilename(file.originalname),
          storedPath: file.path,
          sizeBytes: file.size,
          mimeType: file.mimetype || 'video/mp4',
          durationSeconds: probed.durationSeconds,
          width: probed.width,
          height: probed.height,
          hasAudio: probed.hasAudio,
          createdAt: new Date().toISOString(),
        };
        videoRegistry.set(id, meta);

        res.json({
          videoId: meta.id,
          filename: meta.originalName,
          sizeBytes: meta.sizeBytes,
          durationSeconds: meta.durationSeconds,
          width: meta.width,
          height: meta.height,
          hasAudio: meta.hasAudio,
        });
      } catch (probeErr) {
        fs.unlink(file.path, () => {});
        const msg =
          probeErr instanceof Error
            ? probeErr.message
            : 'FFprobe failed to read video metadata.';
        res.status(422).json({
          error: `Could not inspect uploaded video with FFprobe: ${msg}`,
        });
      }
    });
  });

  app.post('/api/extract-audio', async (req, res) => {
    const { videoId } = req.body ?? {};
    if (typeof videoId !== 'string' || !SAFE_ID_REGEX.test(videoId)) {
      res.status(400).json({ error: 'Valid videoId is required.' });
      return;
    }

    const video = videoRegistry.get(videoId);
    if (!video || !fs.existsSync(video.storedPath)) {
      res.status(404).json({ error: 'Uploaded video not found. Please upload the video again.' });
      return;
    }

    if (!video.hasAudio) {
      res.status(422).json({
        error: 'This video does not contain an audio track to extract.',
      });
      return;
    }

    const audioId = `aud_${crypto.randomBytes(6).toString('hex')}`;
    const outputFilename = `${audioId}.wav`;
    const outputPath = resolveInside(AUDIO_DIR, outputFilename);
    if (!outputPath) {
      res.status(400).json({ error: 'Invalid output path.' });
      return;
    }

    try {
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-i',
          video.storedPath,
          '-vn',
          '-acodec',
          'pcm_s16le',
          '-ar',
          '16000',
          '-ac',
          '1',
          outputPath,
        ],
        { timeout: PROCESSING_TIMEOUT_MS }
      );

      if (!fs.existsSync(outputPath)) {
        throw new Error('FFmpeg completed without producing a WAV file.');
      }

      const stat = fs.statSync(outputPath);
      const probed = await probeMedia(outputPath);
      const meta: AudioMeta = {
        id: audioId,
        videoId: video.id,
        filename: `${path.basename(video.originalName, path.extname(video.originalName))}_extracted.wav`,
        storedPath: outputPath,
        sizeBytes: stat.size,
        durationSeconds: probed.durationSeconds,
        sampleRate: 16000,
        channels: 1,
        createdAt: new Date().toISOString(),
      };
      audioRegistry.set(audioId, meta);

      res.json({
        audioId: meta.id,
        filename: meta.filename,
        sizeBytes: meta.sizeBytes,
        durationSeconds: meta.durationSeconds,
        sampleRate: meta.sampleRate,
        channels: meta.channels,
        playbackUrl: `/api/audio/${meta.id}`,
        downloadUrl: `/api/audio/${meta.id}/download`,
      });
    } catch (err) {
      if (fs.existsSync(outputPath)) fs.unlink(outputPath, () => {});
      const msg = err instanceof Error ? err.message : 'FFmpeg audio extraction failed.';
      res.status(500).json({ error: `FFmpeg extraction error: ${msg}` });
    }
  });

  app.get('/api/audio/:audioId', (req, res) => {
    const { audioId } = req.params;
    if (!SAFE_ID_REGEX.test(audioId)) {
      res.status(400).json({ error: 'Invalid audio ID.' });
      return;
    }
    const meta = audioRegistry.get(audioId);
    if (!meta || !fs.existsSync(meta.storedPath)) {
      res.status(404).json({ error: 'Audio file not found.' });
      return;
    }
    res.setHeader('Content-Type', 'audio/wav');
    res.sendFile(meta.storedPath);
  });

  app.get('/api/audio/:audioId/download', (req, res) => {
    const { audioId } = req.params;
    if (!SAFE_ID_REGEX.test(audioId)) {
      res.status(400).json({ error: 'Invalid audio ID.' });
      return;
    }
    const meta = audioRegistry.get(audioId);
    if (!meta || !fs.existsSync(meta.storedPath)) {
      res.status(404).json({ error: 'Audio file not found.' });
      return;
    }
    res.download(meta.storedPath, meta.filename);
  });

  // Phase 3 — forward real faster-whisper transcription requests to the Python FastAPI backend.
  app.post('/api/transcribe', async (req, res) => {
    const { audioId, language, modelSize } = req.body ?? {};
    if (typeof audioId !== 'string' || !SAFE_ID_REGEX.test(audioId)) {
      res.status(400).json({ error: 'Valid audioId is required.' });
      return;
    }

    const wavPath = resolveInside(AUDIO_DIR, `${audioId}.wav`);
    if (!wavPath || !fs.existsSync(wavPath)) {
      res.status(404).json({
        error: 'Extracted audio file not found. Please extract audio from a video first.',
      });
      return;
    }

    try {
      const controller = new AbortController();
      const timeoutMs = (Number(process.env.TRANSCRIPTION_TIMEOUT_SECONDS) || 600) * 1000;
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      const upstream = await fetch(`${FASTAPI_URL}/api/transcribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioId,
          language: typeof language === 'string' ? language : 'auto',
          modelSize: typeof modelSize === 'string' && modelSize.trim() ? modelSize.trim() : undefined,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      const payload = await upstream.json().catch(() => ({}));
      if (upstream.status === 401 || upstream.status === 403) {
        const host = req.get('host') || '';
        const isLocalHost = host.startsWith('localhost') || host.startsWith('127.0.0.1');
        res.status(503).json({
          error: isLocalHost
            ? `Another local service is occupying port 8000 (HTTP ${upstream.status}). Stop that service or run STOP_APP.bat, then double-click START_APP.bat.`
            : `You are using the AI Studio cloud preview (${host}), which cannot run faster-whisper or reach your PC. Export/download this project to your Windows PC, double-click START_APP.bat, and open http://localhost:3000 instead.`,
        });
        return;
      }
      if (!upstream.ok) {
        const message =
          (payload as Record<string, string>).detail ||
          (payload as Record<string, string>).error ||
          `Transcription failed (HTTP ${upstream.status}).`;
        res.status(upstream.status).json({ error: message });
        return;
      }

      res.json(payload);
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      if (isAbort) {
        res.status(504).json({
          error: 'Transcription timed out while running on CPU. Try a shorter clip or smaller Whisper model (tiny/base).',
        });
        return;
      }
      res.status(503).json({
        error:
          `Cannot reach the Python FastAPI transcription backend at ${FASTAPI_URL}. ` +
          `Start it with START_APP.bat (or: cd backend && venv\\Scripts\\activate && pip install -r requirements.txt && uvicorn app.main:app --reload --host 127.0.0.1 --port 8000).`,
      });
    }
  });

  // Honest Phase 4–7 stubs (not yet implemented)
  const notImplemented = (phase: string, feature: string) => (_req: express.Request, res: express.Response) => {
    res.status(501).json({
      error: `${feature} is scheduled for ${phase} and is not implemented yet.`,
    });
  };

  app.post('/api/split-dialogue', notImplemented('Phase 4', 'Dialogue clip splitting'));
  app.post('/api/generate-prompt', notImplemented('Phase 5', 'Image prompt generation'));
  app.post('/api/animate/:clipId', notImplemented('Phase 6', 'AI lip-sync animation'));
  app.post('/api/merge', notImplemented('Phase 7', 'FFmpeg clip merging'));

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        host: '0.0.0.0',
        port: PORT,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI Dialogue Animation app running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
