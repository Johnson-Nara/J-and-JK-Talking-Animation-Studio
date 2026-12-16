from fastapi import APIRouter, HTTPException

router = APIRouter(prefix="/api", tags=["video"])


@router.post("/split-dialogue")
def split_not_ready():
    raise HTTPException(
        status_code=501,
        detail="Dialogue splitting is planned for Phase 4.",
    )


@router.post("/generate-prompt")
def prompt_not_ready():
    raise HTTPException(
        status_code=501,
        detail="Image prompt generation is planned for Phase 5.",
    )


@router.post("/animate/{clip_id}")
def animate_not_ready(clip_id: str):
    raise HTTPException(
        status_code=501,
        detail=f"AI lip-sync animation for {clip_id} is planned for Phase 6.",
    )


@router.post("/merge")
def merge_not_ready():
    raise HTTPException(
        status_code=501,
        detail="FFmpeg clip merging and MP4 export are planned for Phase 7.",
    )
