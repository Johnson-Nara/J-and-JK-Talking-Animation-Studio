import importlib.util
import threading
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from app.config import (
    ALLOWED_WHISPER_MODELS,
    WHISPER_CACHE_DIR,
    WHISPER_COMPUTE_TYPE,
    WHISPER_CPU_THREADS,
    WHISPER_DEVICE,
    WHISPER_MODEL_SIZE,
    WHISPER_VAD_FILTER,
)

# Single-slot model cache optimized for 8 GB RAM laptops.
# Reuses the already-loaded model across requests without loading multiple copies.
_MODEL_LOCK = threading.Lock()
_CACHED_MODEL: Any = None
_CACHED_MODEL_KEY: Optional[Tuple[str, str, str]] = None


class WhisperUnavailableError(RuntimeError):
    """Raised when faster-whisper is not installed in the active Python environment."""


def is_whisper_installed() -> bool:
    return importlib.util.find_spec("faster_whisper") is not None


def get_whisper_status() -> Dict[str, Any]:
    return {
        "available": is_whisper_installed(),
        "modelSize": WHISPER_MODEL_SIZE,
        "device": WHISPER_DEVICE,
        "computeType": WHISPER_COMPUTE_TYPE,
        "loadedModel": _CACHED_MODEL_KEY[0] if _CACHED_MODEL_KEY else None,
        "cacheDir": str(WHISPER_CACHE_DIR),
    }


def _resolve_model_size(requested: Optional[str]) -> str:
    size = (requested or WHISPER_MODEL_SIZE).strip().lower()
    if size not in ALLOWED_WHISPER_MODELS:
        allowed = ", ".join(sorted(ALLOWED_WHISPER_MODELS))
        raise ValueError(f"Unsupported Whisper model size '{size}'. Allowed: {allowed}.")
    return size


def _get_or_load_model(model_size: str):
    global _CACHED_MODEL, _CACHED_MODEL_KEY

    if not is_whisper_installed():
        raise WhisperUnavailableError(
            "faster-whisper is not installed in the backend Python environment. "
            "Activate your venv and run: pip install faster-whisper"
        )

    key = (model_size, WHISPER_DEVICE, WHISPER_COMPUTE_TYPE)
    with _MODEL_LOCK:
        if _CACHED_MODEL is not None and _CACHED_MODEL_KEY == key:
            return _CACHED_MODEL

        # Drop any previously cached model before loading a new size to save RAM.
        if _CACHED_MODEL is not None and _CACHED_MODEL_KEY != key:
            _CACHED_MODEL = None
            _CACHED_MODEL_KEY = None

        from faster_whisper import WhisperModel

        WHISPER_CACHE_DIR.mkdir(parents=True, exist_ok=True)
        model = WhisperModel(
            model_size,
            device=WHISPER_DEVICE,
            compute_type=WHISPER_COMPUTE_TYPE,
            cpu_threads=WHISPER_CPU_THREADS,
            download_root=str(WHISPER_CACHE_DIR),
        )
        _CACHED_MODEL = model
        _CACHED_MODEL_KEY = key
        return model


def transcribe_audio_file(
    audio_path: Path,
    audio_id: str,
    language_hint: Optional[str] = None,
    model_size: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Transcribe an extracted WAV file using faster-whisper on CPU (int8).

    - Preserves original spoken language (task="transcribe", no translation).
    - Supports Tamil (ta), English (en), and automatic language detection.
    - Uses VAD filtering to reduce hallucinations on silence and background music.
    - Returns UTF-8 Tamil/English Unicode text with segment timestamps.
    """
    if not audio_path.exists():
        raise FileNotFoundError(f"Audio file not found: {audio_path}")

    resolved_model_size = _resolve_model_size(model_size)
    normalized_lang: Optional[str] = None
    if language_hint and language_hint.strip().lower() not in {"", "auto"}:
        normalized_lang = language_hint.strip().lower()
        if normalized_lang not in {"ta", "en"}:
            raise ValueError("Language must be 'auto', 'ta' (Tamil), or 'en' (English).")

    model = _get_or_load_model(resolved_model_size)

    # Beam size 5 keeps Tamil/English accuracy strong while staying CPU-friendly.
    vad_parameters = {"min_silence_duration_ms": 400, "speech_pad_ms": 200}
    segments_iter, info = model.transcribe(
        str(audio_path),
        language=normalized_lang,
        task="transcribe",
        beam_size=5,
        vad_filter=WHISPER_VAD_FILTER,
        vad_parameters=vad_parameters,
        condition_on_previous_text=False,
    )

    detected_language = (info.language or normalized_lang or "unknown").strip()
    language_probability = (
        round(float(info.language_probability), 4)
        if getattr(info, "language_probability", None) is not None
        else None
    )
    duration_seconds = (
        round(float(info.duration), 2)
        if getattr(info, "duration", None) is not None
        else None
    )

    segments: List[Dict[str, Any]] = []
    text_parts: List[str] = []

    for idx, seg in enumerate(segments_iter, start=1):
        cleaned = (seg.text or "").strip()
        if not cleaned:
            continue
        start_s = round(max(0.0, float(seg.start)), 2)
        end_s = round(max(start_s, float(seg.end)), 2)
        segments.append(
            {
                "id": f"seg_{uuid.uuid4().hex[:10]}",
                "segmentNumber": idx,
                "start": start_s,
                "end": end_s,
                "text": cleaned,
                "language": detected_language,
            }
        )
        text_parts.append(cleaned)

    # Renumber sequentially in case empty segments were skipped.
    for number, item in enumerate(segments, start=1):
        item["segmentNumber"] = number

    return {
        "audioId": audio_id,
        "language": detected_language,
        "languageProbability": language_probability,
        "durationSeconds": duration_seconds,
        "modelSize": resolved_model_size,
        "device": WHISPER_DEVICE,
        "computeType": WHISPER_COMPUTE_TYPE,
        "text": " ".join(text_parts),
        "segments": segments,
    }
