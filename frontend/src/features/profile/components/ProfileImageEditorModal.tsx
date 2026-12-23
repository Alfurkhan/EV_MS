import { useEffect, useMemo, useRef, useState } from "react";
import { ImagePlus, Minus, Plus, RotateCcw, X } from "lucide-react";

type Props = {
    source: string;
    kind: "photo" | "banner";
    onClose: () => void;
    onSave: (file: File) => Promise<void>;
};

export default function ProfileImageEditorModal({ source, kind, onClose, onSave }: Props) {
    const isPhoto = kind === "photo";
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [zoom, setZoom] = useState(1);
    const [panX, setPanX] = useState(0);
    const [panY, setPanY] = useState(0);
    const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const dimensions = useMemo(() => isPhoto
        ? { width: 900, height: 900 }
        : { width: 1500, height: 500 }, [isPhoto]);

    useEffect(() => {
        const image = new Image();
        image.onload = () => setImageSize({ width: image.naturalWidth, height: image.naturalHeight });
        image.onerror = () => setError("This image could not be opened. Please choose another file.");
        image.src = source;
    }, [source]);

    const handleSave = async () => {
        if (!imageSize || !canvasRef.current) return;
        setSaving(true);
        setError("");
        try {
            const canvas = canvasRef.current;
            canvas.width = dimensions.width;
            canvas.height = dimensions.height;
            const context = canvas.getContext("2d");
            if (!context) throw new Error("Image editor is unavailable.");
            const image = new Image();
            image.src = source;
            await new Promise<void>((resolve, reject) => {
                image.onload = () => resolve();
                image.onerror = () => reject(new Error("Could not render this image."));
            });
            const baseScale = Math.max(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
            const scale = baseScale * zoom;
            const drawWidth = image.naturalWidth * scale;
            const drawHeight = image.naturalHeight * scale;
            const dx = (canvas.width - drawWidth) / 2 + panX * Math.max(0, drawWidth - canvas.width) / 2;
            const dy = (canvas.height - drawHeight) / 2 + panY * Math.max(0, drawHeight - canvas.height) / 2;
            context.drawImage(image, dx, dy, drawWidth, drawHeight);
            const blob = await new Promise<Blob>((resolve, reject) =>
                canvas.toBlob(value => value ? resolve(value) : reject(new Error("Could not prepare the image.")), "image/jpeg", 0.92)
            );
            const file = new File([blob], isPhoto ? "profile-photo.jpg" : "profile-banner.jpg", { type: "image/jpeg" });
            await onSave(file);
            onClose();
        } catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : "Could not save this image. Please try again.");
        } finally {
            setSaving(false);
        }
    };

    const imageStyle = {
        transform: `translate(${panX * (zoom - 1) * 50}%, ${panY * (zoom - 1) * 50}%) scale(${zoom})`,
    };

    return (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" onMouseDown={event => {
            if (event.target === event.currentTarget && !saving) onClose();
        }}>
            <section role="dialog" aria-modal="true" aria-labelledby="image-editor-title" className="flex max-h-[min(90vh,760px)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
                <header className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
                    <div>
                        <h2 id="image-editor-title" className="text-lg font-semibold text-slate-900">{isPhoto ? "Adjust profile picture" : "Adjust profile banner"}</h2>
                        <p className="mt-1 text-sm text-slate-500">Position and zoom your image before saving.</p>
                    </div>
                    <button type="button" onClick={onClose} disabled={saving} aria-label="Close image editor" className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100"><X size={20} /></button>
                </header>

                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
                    <div className="flex min-h-64 items-center justify-center rounded-xl bg-slate-100 p-5">
                        <div className={isPhoto
                            ? "relative aspect-square w-full max-w-[300px] overflow-hidden rounded-full bg-slate-200 ring-4 ring-white shadow-lg"
                            : "relative aspect-[3/1] w-full overflow-hidden rounded-xl bg-slate-200 ring-4 ring-white shadow-lg"}>
                            <img src={source} alt="Image crop preview" className="h-full w-full object-cover transition-transform duration-75" style={imageStyle} />
                            {isPhoto && <div className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-black/10" />}
                        </div>
                    </div>

                    <div className="space-y-4">
                        <div>
                            <div className="mb-2 flex items-center justify-between text-sm font-medium text-slate-700"><label htmlFor="image-zoom">Zoom</label><span className="tabular-nums text-slate-500">{zoom.toFixed(1)}×</span></div>
                            <div className="flex items-center gap-3"><Minus size={16} className="text-slate-400" /><input id="image-zoom" type="range" min="1" max="3" step="0.05" value={zoom} onChange={event => setZoom(Number(event.target.value))} className="w-full accent-brand" /><Plus size={16} className="text-slate-400" /></div>
                        </div>
                        <div>
                            <div className="mb-2 flex items-center justify-between text-sm font-medium text-slate-700"><label htmlFor="image-horizontal">Horizontal position</label><span className="text-slate-500">{Math.round(panX * 100)}%</span></div>
                            <input id="image-horizontal" type="range" min="-1" max="1" step="0.01" value={panX} onChange={event => setPanX(Number(event.target.value))} className="w-full accent-brand" />
                        </div>
                        <div>
                            <div className="mb-2 flex items-center justify-between text-sm font-medium text-slate-700"><label htmlFor="image-vertical">Vertical position</label><span className="text-slate-500">{Math.round(panY * 100)}%</span></div>
                            <input id="image-vertical" type="range" min="-1" max="1" step="0.01" value={panY} onChange={event => setPanY(Number(event.target.value))} className="w-full accent-brand" />
                        </div>
                        <button type="button" onClick={() => { setZoom(1); setPanX(0); setPanY(0); }} className="inline-flex items-center gap-2 text-sm font-medium text-brand hover:underline"><RotateCcw size={15} /> Reset adjustments</button>
                        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
                    </div>
                    <canvas ref={canvasRef} className="hidden" />
                </div>

                <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:px-6">
                    <span className="text-xs text-slate-400">{isPhoto ? "Circular crop preview" : "Wide banner preview"}</span>
                    <div className="flex items-center gap-2">
                        <button type="button" onClick={onClose} disabled={saving} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50">Cancel</button>
                        <button type="button" onClick={() => void handleSave()} disabled={!imageSize || saving} className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"><ImagePlus size={16} /> {saving ? "Saving..." : isPhoto ? "Save Profile" : "Save Banner"}</button>
                    </div>
                </footer>
            </section>
        </div>
    );
}
