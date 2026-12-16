import json
import re
import subprocess
from pathlib import Path
from typing import Optional
from app.config import PROCESSING_TIMEOUT_SECONDS

SAFE_ID_RE = re.compile(r"^[a-zA-Z0-9_-]{8,64}$")


def sanitize_filename(filename: str) -> str:
    base = Path(filename).name
    cleaned = re.sub(r"[^a-zA-Z0-9._-]", "_", base)
    return cleaned[:120] or "video.mp4"


def check_binary(name: str) -> Optional[str]:
    try:
        res = subprocess.run(
            [name, "-version"],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
        if res.returncode == 0:
            return (res.stdout.splitlines() or ["available"])[0].strip()
    except (FileNotFoundError, subprocess.SubprocessError):
        pass
    return None


def probe_media(file_path: Path) -> dict:
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_format",
        "-show_streams",
        "-of",
        "json",
        str(file_path),
    ]
    res = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    if res.returncode != 0:
        raise RuntimeError(res.stderr.strip() or "FFprobe failed to read file metadata.")

    data = json.loads(res.stdout or "{}")
    streams = data.get("streams", [])
    video_stream = next((s for s in streams if s.get("codec_type") == "video"), None)
    audio_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)
    raw_duration = data.get("format", {}).get("duration")

    duration = None
    if raw_duration is not None:
        try:
            duration = round(float(raw_duration), 2)
        except ValueError:
            duration = None

    return {
        "durationSeconds": duration,
        "width": video_stream.get("width") if video_stream else None,
        "height": video_stream.get("height") if video_stream else None,
        "hasAudio": audio_stream is not None,
    }


def extract_audio_to_wav(input_video: Path, output_wav: Path) -> dict:
    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(input_video),
        "-vn",
        "-acodec",
        "pcm_s16le",
        "-ar",
        "16000",
        "-ac",
        "1",
        str(output_wav),
    ]
    res = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        timeout=PROCESSING_TIMEOUT_SECONDS,
        check=False,
    )
    if res.returncode != 0 or not output_wav.exists():
        raise RuntimeError(res.stderr.strip() or "FFmpeg failed to extract WAV audio.")

    meta = probe_media(output_wav)
    return {
        "sizeBytes": output_wav.stat().st_size,
        "durationSeconds": meta["durationSeconds"],
        "sampleRate": 16000,
        "channels": 1,
    }
