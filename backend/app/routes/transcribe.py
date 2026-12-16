from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.config import AUDIO_DIR
from app.routes.audio import AUDIO_STORE
from app.services.ffmpeg_service import SAFE_ID_RE
from app.services.whisper_service import (
    WhisperUnavailableError,
    transcribe_audio_file,
)

router = APIRouter(prefix="/api", tags=["transcription"])


class TranscribeRequest(BaseModel):
    audioId: str
    language: Optional[str] = "auto"
    modelSize: Optional[str] = None


def _resolve_audio_path(audio_id: str) -> Path:
    record = AUDIO_STORE.get(audio_id)
    if record:
        stored = Path(record["storedPath"]).resolve()
        if stored.exists():
            return stored

    # Fallback to disk lookup so extracted WAV files remain usable across --reload restarts
    # or when extracted by the Node/Express preview server sharing storage/audio.
    candidate = (AUDIO_DIR / f"{audio_id}.wav").resolve()
    if str(candidate).startswith(str(AUDIO_DIR.resolve())) and candidate.exists():
        return candidate

    raise HTTPException(
        status_code=404,
        detail="Extracted audio file not found. Please extract audio from a video first.",
    )


@router.post("/transcribe")
def transcribe_audio(body: TranscribeRequest):
    if not SAFE_ID_RE.match(body.audioId):
        raise HTTPException(status_code=400, detail="Invalid audio ID.")

    audio_path = _resolve_audio_path(body.audioId)

    try:
        return transcribe_audio_file(
            audio_path=audio_path,
            audio_id=body.audioId,
            language_hint=body.language,
            model_size=body.modelSize,
        )
    except WhisperUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Transcription failed: {exc}",
        ) from exc
