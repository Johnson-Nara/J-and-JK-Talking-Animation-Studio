from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import ALLOWED_ORIGINS, MAX_UPLOAD_BYTES
from app.routes import audio, transcribe, upload, video
from app.services.ffmpeg_service import check_binary
from app.services.whisper_service import get_whisper_status

app = FastAPI(
    title="AI Dialogue Animation Studio API",
    version="0.3.0",
    description="Phases 1–3 backend for video upload, FFprobe metadata, FFmpeg WAV extraction, and faster-whisper transcription.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

app.include_router(upload.router)
app.include_router(audio.router)
app.include_router(transcribe.router)
app.include_router(video.router)


@app.get("/api/health")
def health():
    ffmpeg_ver = check_binary("ffmpeg")
    ffprobe_ver = check_binary("ffprobe")
    whisper = get_whisper_status()
    return {
        "ok": True,
        "ffmpeg": bool(ffmpeg_ver),
        "ffmpegVersion": ffmpeg_ver,
        "ffprobe": bool(ffprobe_ver),
        "ffprobeVersion": ffprobe_ver,
        "whisperAvailable": whisper["available"],
        "whisperModelSize": whisper["modelSize"],
        "whisperDevice": whisper["device"],
        "whisperComputeType": whisper["computeType"],
        "maxUploadMb": MAX_UPLOAD_BYTES // (1024 * 1024),
        "phase": "Phases 1, 2 & 3 Active",
    }
