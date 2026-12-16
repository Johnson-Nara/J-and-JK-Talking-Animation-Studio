import uuid
from pathlib import Path
from fastapi import APIRouter, File, HTTPException, UploadFile
from app.config import ALLOWED_VIDEO_EXTENSIONS, MAX_UPLOAD_BYTES, UPLOADS_DIR
from app.services.ffmpeg_service import probe_media, sanitize_filename

router = APIRouter(prefix="/api", tags=["upload"])

VIDEO_STORE: dict[str, dict] = {}


@router.post("/upload")
async def upload_video(file: UploadFile = File(...)):
    original_name = sanitize_filename(file.filename or "video.mp4")
    ext = Path(original_name).suffix.lower()

    if ext not in ALLOWED_VIDEO_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported video format. Allowed: MP4, MOV, WebM, MKV.",
        )

    video_id = f"vid_{uuid.uuid4().hex[:12]}"
    dest = (UPLOADS_DIR / f"{video_id}_{original_name}").resolve()
    if not str(dest).startswith(str(UPLOADS_DIR.resolve())):
        raise HTTPException(status_code=400, detail="Invalid file path.")

    total_bytes = 0
    try:
        with dest.open("wb") as out:
            while chunk := await file.read(1024 * 1024):
                total_bytes += len(chunk)
                if total_bytes > MAX_UPLOAD_BYTES:
                    out.close()
                    dest.unlink(missing_ok=True)
                    raise HTTPException(
                        status_code=413,
                        detail=f"File exceeds {MAX_UPLOAD_BYTES // (1024 * 1024)} MB limit.",
                    )
                out.write(chunk)

        meta = probe_media(dest)
    except HTTPException:
        raise
    except Exception as exc:
        dest.unlink(missing_ok=True)
        raise HTTPException(status_code=422, detail=f"FFprobe error: {exc}") from exc

    record = {
        "videoId": video_id,
        "filename": original_name,
        "storedPath": str(dest),
        "sizeBytes": total_bytes,
        **meta,
    }
    VIDEO_STORE[video_id] = record

    return {
        "videoId": record["videoId"],
        "filename": record["filename"],
        "sizeBytes": record["sizeBytes"],
        "durationSeconds": record["durationSeconds"],
        "width": record["width"],
        "height": record["height"],
        "hasAudio": record["hasAudio"],
    }
