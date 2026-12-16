import uuid
from pathlib import Path
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel
from app.config import AUDIO_DIR
from app.routes.upload import VIDEO_STORE
from app.services.ffmpeg_service import SAFE_ID_RE, extract_audio_to_wav

router = APIRouter(prefix="/api", tags=["audio"])

AUDIO_STORE: dict[str, dict] = {}


class ExtractAudioRequest(BaseModel):
    videoId: str


@router.post("/extract-audio")
def extract_audio(body: ExtractAudioRequest):
    if not SAFE_ID_RE.match(body.videoId):
        raise HTTPException(status_code=400, detail="Invalid video ID.")

    video = VIDEO_STORE.get(body.videoId)
    if not video:
        raise HTTPException(status_code=404, detail="Uploaded video not found.")

    input_path = Path(video["storedPath"])
    if not input_path.exists():
        raise HTTPException(status_code=404, detail="Source video file is missing on disk.")

    if not video.get("hasAudio"):
        raise HTTPException(
            status_code=422,
            detail="This video does not contain an audio track to extract.",
        )

    audio_id = f"aud_{uuid.uuid4().hex[:12]}"
    output_path = (AUDIO_DIR / f"{audio_id}.wav").resolve()
    if not str(output_path).startswith(str(AUDIO_DIR.resolve())):
        raise HTTPException(status_code=400, detail="Invalid output path.")

    try:
        info = extract_audio_to_wav(input_path, output_path)
    except Exception as exc:
        output_path.unlink(missing_ok=True)
        raise HTTPException(status_code=500, detail=f"FFmpeg extraction failed: {exc}") from exc

    stem = Path(video["filename"]).stem
    download_name = f"{stem}_extracted.wav"

    AUDIO_STORE[audio_id] = {
        "audioId": audio_id,
        "videoId": body.videoId,
        "filename": download_name,
        "storedPath": str(output_path),
        **info,
    }

    return {
        "audioId": audio_id,
        "filename": download_name,
        "sizeBytes": info["sizeBytes"],
        "durationSeconds": info["durationSeconds"],
        "sampleRate": info["sampleRate"],
        "channels": info["channels"],
        "playbackUrl": f"/api/audio/{audio_id}",
        "downloadUrl": f"/api/audio/{audio_id}/download",
    }


@router.get("/audio/{audio_id}")
def stream_audio(audio_id: str):
    if not SAFE_ID_RE.match(audio_id):
        raise HTTPException(status_code=400, detail="Invalid audio ID.")
    record = AUDIO_STORE.get(audio_id)
    if not record or not Path(record["storedPath"]).exists():
        raise HTTPException(status_code=404, detail="Audio file not found.")
    return FileResponse(record["storedPath"], media_type="audio/wav")


@router.get("/audio/{audio_id}/download")
def download_audio(audio_id: str):
    if not SAFE_ID_RE.match(audio_id):
        raise HTTPException(status_code=400, detail="Invalid audio ID.")
    record = AUDIO_STORE.get(audio_id)
    if not record or not Path(record["storedPath"]).exists():
        raise HTTPException(status_code=404, detail="Audio file not found.")
    return FileResponse(
        record["storedPath"],
        media_type="audio/wav",
        filename=record["filename"],
    )
