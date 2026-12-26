import { useEffect, useMemo, useRef, useState } from "react";
import { ImagePlus, Minus, Plus, RotateCcw, X } from "lucide-react";

type Props = {
    source: string;
    kind: "photo" | "banner";
    onClose: () => void;
    onSave: (file: File, sourceFile: File) => Promise<void>;
};

export default function ProfileImageEditorModal({ source, kind, onClose, onSave }: Props) {
    const isPhoto = kind === "photo";
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const previewRef = useRef<HTMLDivElement>(null);
    const dragRef = useRef<{ pointerId: number; startX: number; startY: number; panX: number; panY: number } | null>(null);
    const [dragging, setDragging] = useState(false);
    const DEFAULT_EDIT_ZOOM = 1.25;
    const [zoom, setZoom] = useState(DEFAULT_EDIT_ZOOM);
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

    const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
        if (saving || !imageSize) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const baseScale = Math.max(rect.width / imageSize.width, rect.height / imageSize.height);
        const availableX = imageSize.width * baseScale * zoom - rect.width;
        const availableY = imageSize.height * baseScale * zoom - rect.height;
        if (availableX <= 1 && availableY <= 1) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, panX, panY };
        setDragging(true);
    };

    const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (!imageSize) return;
        const baseScale = Math.max(rect.width / imageSize.width, rect.height / imageSize.height);
        const maxX = Math.max(1, (imageSize.width * baseScale * zoom - rect.width) / 2);
        const maxY = Math.max(1, (imageSize.height * baseScale * zoom - rect.height) / 2);
        setPanX(Math.max(-1, Math.min(1, drag.panX + (event.clientX - drag.startX) / maxX)));
        setPanY(Math.max(-1, Math.min(1, drag.panY + (event.clientY - drag.startY) / maxY)));
    };

    const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
        if (dragRef.current?.pointerId !== event.pointerId) return;
        dragRef.current = null;
        setDragging(false);
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    };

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
            const originalResponse = await fetch(source);
            if (!originalResponse.ok) throw new Error("Could not load the original image for saving.");
            const originalBlob = await originalResponse.blob();
            const originalType = originalBlob.type || "image/jpeg";
            const originalExtension = originalType === "image/png" ? ".png" : originalType === "image/webp" ? ".webp" : ".jpg";
            const originalFile = new File([originalBlob], (isPhoto ? "profile-photo-original" : "profile-banner-original") + originalExtension, { type: originalType });
            await onSave(file, originalFile);
            onClose();
        } catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : "Could not save this image. Please try again.");
        } finally {
            setSaving(false);
        }
    };

    const previewRect = previewRef.current?.getBoundingClientRect();
    const baseScale = imageSize && previewRect
        ? Math.max(previewRect.width / imageSize.width, previewRect.height / imageSize.height)
        : 0;
    const maxPanX = imageSize && previewRect ? Math.max(0, (imageSize.width * baseScale * zoom - previewRect.width) / 2) : 0;
    const maxPanY = imageSize && previewRect ? Math.max(0, (imageSize.height * baseScale * zoom - previewRect.height) / 2) : 0;
    // Render the full source image at its natural cover dimensions. Using
    // object-cover on a container-sized <img> crops it before dragging, which
    // exposes empty space when the already-cropped element is translated.
    const imageStyle: React.CSSProperties = previewRect && imageSize ? {
        position: "absolute",
        left: `calc(50% + ${panX * maxPanX}px)`,
        top: `calc(50% + ${panY * maxPanY}px)`,
        width: imageSize.width * baseScale,
        height: imageSize.height * baseScale,
        maxWidth: "none",
        transform: `translate(-50%, -50%) scale(${zoom})`,
        transformOrigin: "center center",
        pointerEvents: "none",
        userSelect: "none",
    } : { display: "none" };

    return (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" onMouseDown={event => {
            if (event.target === event.currentTarget && !saving) onClose();
        }}>
            <section role="dialog" aria-modal="true" aria-labelledby="image-editor-title" className="flex max-h-[min(90vh,760px)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
                <header className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
                    <div>
                        <h2 id="image-editor-title" className="text-lg font-semibold text-slate-900">{isPhoto ? "Adjust profile picture" : "Adjust profile banner"}</h2>
                        <p className="mt-1 text-sm text-slate-500">Drag to position your image and use zoom to fine-tune the crop.</p>
                    </div>
                    <button type="button" onClick={onClose} disabled={saving} aria-label="Close image editor" className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100"><X size={20} /></button>
                </header>

                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
                    <div className="flex min-h-64 items-center justify-center rounded-xl bg-slate-100 p-5">
                        <div
                            ref={previewRef}
                            onPointerDown={handlePointerDown}
                            onPointerMove={handlePointerMove}
                            onPointerUp={handlePointerUp}
                            onPointerCancel={handlePointerUp}
                            className={(isPhoto
                                ? "relative aspect-square w-full max-w-[300px] overflow-hidden rounded-full bg-slate-200 ring-4 ring-white shadow-lg "
                                : "relative aspect-[3/1] w-full overflow-hidden rounded-xl bg-slate-200 ring-4 ring-white shadow-lg ") + (imageSize && (maxPanX > 0 || maxPanY > 0) ? (dragging ? "cursor-grabbing" : "cursor-grab") : "cursor-default") + " select-none touch-none"}
                            aria-label="Drag image to adjust its position"
                        >
                            <img src={source} alt="Image crop preview" draggable={false} className="select-none" style={imageStyle} />
                            {isPhoto && <div className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-black/10" />}
                        </div>
                    </div>

                    <div className="space-y-4">
                        <div>
                            <div className="mb-2 flex items-center justify-between text-sm font-medium text-slate-700"><label htmlFor="image-zoom">Zoom</label><span className="tabular-nums text-slate-500">{zoom.toFixed(1)}×</span></div>
                            <div className="flex items-center gap-3"><Minus size={16} className="text-slate-400" /><input id="image-zoom" type="range" min="1" max="3" step="0.05" value={zoom} onChange={event => setZoom(Number(event.target.value))} className="w-full accent-brand" /><Plus size={16} className="text-slate-400" /></div>
                        </div>
                        <p className="text-sm text-slate-500">
                            {imageSize && (maxPanX > 0 || maxPanY > 0) ? "Drag the image inside the crop area to position it. Use zoom for finer framing." : "Your image already fills the crop area. Increase zoom to create room for repositioning."}
                        </p>
                        <button type="button" onClick={() => { setZoom(DEFAULT_EDIT_ZOOM); setPanX(0); setPanY(0); }} className="inline-flex items-center gap-2 text-sm font-medium text-brand hover:underline"><RotateCcw size={15} /> Reset adjustments</button>
                        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
                    </div>
                    <canvas ref={canvasRef} className="hidden" />
                </div>

                <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:px-6">
                    <span className="text-xs text-slate-400">{isPhoto ? "Drag to reposition · Circular crop" : "Drag to reposition · Wide banner"}</span>
                    <div className="flex items-center gap-2">
                        <button type="button" onClick={onClose} disabled={saving} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50">Cancel</button>
                        <button type="button" onClick={() => void handleSave()} disabled={!imageSize || saving} className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"><ImagePlus size={16} /> {saving ? "Saving..." : isPhoto ? "Save Profile" : "Save Banner"}</button>
                    </div>
                </footer>
            </section>
        </div>
    );
}
