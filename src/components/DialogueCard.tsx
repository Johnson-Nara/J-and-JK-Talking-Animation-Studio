import { useRef, useState } from 'react';
import { Copy, Check, Image as ImageIcon, Play, Sparkles, Clock } from 'lucide-react';

interface DialogueCardProps {
  clipNumber: number;
  startTime: string;
  endTime: string;
  speaker: string;
  dialogue: string;
  defaultPrompt: string;
}

export function DialogueCard({
  clipNumber,
  startTime,
  endTime,
  speaker,
  dialogue,
  defaultPrompt,
}: DialogueCardProps) {
  const [prompt, setPrompt] = useState(defaultPrompt);
  const [copied, setCopied] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleImagePick = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('Please select a PNG, JPG, or JPEG character image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImagePreview(reader.result);
        setImageName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-mono font-bold text-amber-400">
            Clip #{String(clipNumber).padStart(2, '0')}
          </span>
          <span className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-0.5 font-mono text-slate-300">
            <Clock className="h-3 w-3" />
            {startTime} – {endTime}
          </span>
          <span className="rounded bg-slate-800 px-2 py-0.5 font-medium text-slate-200">
            {speaker}
          </span>
        </div>
        <span className="text-[11px] font-mono text-slate-500">Preview Card Structure</span>
      </div>

      <p className="text-sm text-slate-300 italic">{dialogue}</p>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-slate-300">
              Image Prompt (Phase 5)
            </label>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copied' : 'Copy Prompt'}
            </button>
          </div>
          <textarea
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
          />
        </div>

        <div className="space-y-2">
          <label className="text-xs font-medium text-slate-300">
            Manual Character Image Upload
          </label>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/jpg"
            className="hidden"
            onChange={(e) => {
              handleImagePick(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          {imagePreview ? (
            <div className="relative overflow-hidden rounded-lg border border-slate-700 bg-slate-900 h-28 flex items-center justify-center">
              <img
                src={imagePreview}
                alt={imageName || 'Character'}
                className="h-full w-full object-contain"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="absolute bottom-2 right-2 rounded bg-slate-950/90 border border-slate-700 px-2 py-1 text-[11px] text-slate-200 cursor-pointer"
              >
                Replace
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full h-28 rounded-lg border border-dashed border-slate-700 bg-slate-900/70 flex flex-col items-center justify-center gap-1.5 text-xs text-slate-400 hover:border-amber-500/60 hover:text-slate-200 cursor-pointer"
            >
              <ImageIcon className="h-5 w-5 text-amber-400" />
              <span>Upload Character Image (PNG / JPG)</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          <Play className="h-3.5 w-3.5" />
          Clip audio playback will appear here after Phase 4 dialogue splitting.
        </span>
        <button
          type="button"
          disabled
          title="AI lip-sync animation will be implemented in Phase 6."
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-400 opacity-60 cursor-not-allowed"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Animate Clip (Phase 6)
        </button>
      </div>
    </div>
  );
}
