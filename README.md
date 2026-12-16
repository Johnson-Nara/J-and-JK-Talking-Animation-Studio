# Single-Page AI Dialogue Animation Web Application

One single webpage containing the workflow to turn a reference video into dialogue-based animated clips using manually uploaded character images and FFmpeg.

**Current Status:** **Phase 1 & Phase 2 Complete** (Video upload, video preview, real FFprobe metadata, real FFmpeg WAV audio extraction, audio playback, and WAV download). Phases 3–7 are honestly marked as not yet implemented.

---

## Project Structure

- `src/` — Single-page React + Vite + Tailwind CSS UI (`App.tsx`, `components/VideoUpload.tsx`, `components/AudioExtractor.tsx`, `components/DialogueCard.tsx`, `services/api.ts`)
- `server.ts` — Express + Vite dev server on port `3000` calling real `ffmpeg` / `ffprobe` for live preview
- `backend/` — Complete Python **FastAPI** backend (`app/main.py`, `app/config.py`, `app/routes/upload.py`, `app/routes/audio.py`, `app/routes/video.py`, `app/services/ffmpeg_service.py`, `requirements.txt`, `.env.example`) for running locally on Windows 10/11
- `storage/` — Local storage folders (`uploads/`, `audio/`, `images/`, `clips/`, `exports/`)

---

## Windows 10/11 Setup Instructions

### 1. Install Prerequisites (Free)
- **Node.js 20+**: https://nodejs.org/
- **Python 3.11+**: https://www.python.org/downloads/ (check *"Add Python to PATH"*)
- **FFmpeg & FFprobe**:
  ```powershell
  winget install Gyan.FFmpeg
  ```
  Restart your terminal and confirm:
  ```powershell
  ffmpeg -version
  ffprobe -version
  ```

### 2. Run the Frontend + Express FFmpeg Server
```powershell
npm install
npm run dev
```
Open `http://localhost:3000`.

### 3. *(Optional)* Run the Python FastAPI Backend Locally
```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
Health check: `http://127.0.0.1:8000/api/health`
