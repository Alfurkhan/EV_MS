import { useEffect, useRef, useState } from "react";
import type { Profile } from "../types/profile";
import {
    Camera, Pencil, GraduationCap, BadgeCheck, UserRound, Trash2,
    Upload, SlidersHorizontal, Info, BookOpen, Calculator, FlaskConical,
    Lightbulb, Microscope, Ruler, Globe, Atom, Notebook,
    Asterisk, Circle, Plus, Sparkles, Triangle, X, Square
} from "lucide-react";
import ProfileImageEditorModal from "./ProfileImageEditorModal";

type Props = {
    profile: Profile;
    profileImageSrc?: string | null;
    profileImageOriginalSrc?: string | null;
    profileBannerSrc?: string | null;
    profileBannerOriginalSrc?: string | null;
    onEdit: () => void;
    onUpload: (file: File, sourceFile: File) => Promise<void>;
    onRemovePhoto: () => Promise<void>;
    onUploadBanner: (file: File, sourceFile: File) => Promise<void>;
    onRemoveBanner: () => Promise<void>;
    uploading?: boolean;
    onValidationError: (message: string) => void;
};

type EditorState = { kind: "photo" | "banner"; source: string } | null;

const doodleIcons = [
    BookOpen, Calculator, FlaskConical, Lightbulb, Microscope,
    Ruler, Globe, Atom, Notebook, GraduationCap, Pencil,
];

const fillerIcons = [Asterisk, Circle, Plus, Sparkles, Triangle, X, Square];

// Seeded random placement creates an organic wallpaper while keeping its layout stable.
const createBannerDoodles = () => {
    let seed = 94721;
    const random = () => {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
    };

    const width = 1200;
    const height = 220;
    const minDistance = 18.5;
    const cellSize = minDistance / Math.SQRT2;
    const gridWidth = Math.ceil(width / cellSize);
    const gridHeight = Math.ceil(height / cellSize);
    const grid: number[][] = Array.from({ length: gridWidth * gridHeight }, () => []);
    const points: { x: number; y: number }[] = [];
    const targetCount = 390;
    let attempts = 0;

    while (points.length < targetCount && attempts < 50000) {
        attempts += 1;
        const x = random() * width;
        const y = random() * height;
        const cellX = Math.floor(x / cellSize);
        const cellY = Math.floor(y / cellSize);
        let fits = true;

        for (let gx = Math.max(0, cellX - 2); gx <= Math.min(gridWidth - 1, cellX + 2) && fits; gx++) {
            for (let gy = Math.max(0, cellY - 2); gy <= Math.min(gridHeight - 1, cellY + 2) && fits; gy++) {
                for (const pointIndex of grid[gx + gy * gridWidth]) {
                    const point = points[pointIndex];
                    if (Math.hypot(point.x - x, point.y - y) < minDistance) {
                        fits = false;
                        break;
                    }
                }
            }
        }

        if (fits) {
            const pointIndex = points.push({ x, y }) - 1;
            grid[cellX + cellY * gridWidth].push(pointIndex);
        }
    }

    return points.map(({ x, y }, index) => {
        const isFiller = random() < 0.28;
        const Icon = isFiller
            ? fillerIcons[Math.floor(random() * fillerIcons.length)]
            : doodleIcons[Math.floor(random() * doodleIcons.length)];
        const sizeRoll = random();

        return {
            Icon,
            left: (x / width) * 100,
            top: (y / height) * 100,
            rotate: Math.round(random() * 80 - 40),
            // A small minority of main doodles become visual anchors; most stay compact.
            size: isFiller
                ? 7 + Math.round(random() * 5)
                : sizeRoll < 0.14
                    ? 23 + Math.round(random() * 5)
                    : 13 + Math.round(random() * 7),
            opacity: isFiller ? 0.28 + random() * 0.14 : 0.34 + random() * 0.16,
            key: index,
        };
    });
};

const bannerDoodles = createBannerDoodles();


export default function ProfileCard({
    profile, profileImageSrc, profileImageOriginalSrc, profileBannerSrc, profileBannerOriginalSrc, onEdit,
    onUpload, onRemovePhoto, onUploadBanner, onRemoveBanner,
    uploading = false, onValidationError,
}: Props) {
    const photoInputRef = useRef<HTMLInputElement>(null);
    const bannerInputRef = useRef<HTMLInputElement>(null);
    const photoMenuRef = useRef<HTMLDivElement>(null);
    const bannerMenuRef = useRef<HTMLDivElement>(null);
    const [photoMenuOpen, setPhotoMenuOpen] = useState(false);
    const [bannerMenuOpen, setBannerMenuOpen] = useState(false);
    const [editor, setEditor] = useState<EditorState>(null);
    const [confirmDelete, setConfirmDelete] = useState<"photo" | "banner" | null>(null);
    const [deleteBusy, setDeleteBusy] = useState(false);

    useEffect(() => {
        const onPointerDown = (event: MouseEvent) => {
            const target = event.target as Node;
            if (!photoMenuRef.current?.contains(target)) setPhotoMenuOpen(false);
            if (!bannerMenuRef.current?.contains(target)) setBannerMenuOpen(false);
        };
        document.addEventListener("mousedown", onPointerDown);
        return () => document.removeEventListener("mousedown", onPointerDown);
    }, []);

    useEffect(() => () => {
        if (editor?.source.startsWith("blob:")) URL.revokeObjectURL(editor.source);
    }, [editor]);

    const validateAndOpen = (file: File | undefined, kind: "photo" | "banner") => {
        if (!file) return;
        const maxBytes = kind === "photo" ? 2 : 5;
        if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
            onValidationError("Choose a PNG, JPG, JPEG or WebP image.");
            return;
        }
        if (file.size > maxBytes * 1024 * 1024) {
            onValidationError(`The ${kind === "photo" ? "profile picture" : "profile banner"} must be ${maxBytes} MB or smaller.`);
            return;
        }
        setEditor({ kind, source: URL.createObjectURL(file) });
    };

    const openExistingEditor = (kind: "photo" | "banner") => {
        const source = kind === "photo" ? (profileImageOriginalSrc || profileImageSrc) : (profileBannerOriginalSrc || profileBannerSrc);
        if (!source) return;
        setEditor({ kind, source });
        setPhotoMenuOpen(false);
        setBannerMenuOpen(false);
    };

    const saveEditedImage = async (file: File, sourceFile: File) => {
        if (editor?.kind === "photo") await onUpload(file, sourceFile);
        else if (editor?.kind === "banner") await onUploadBanner(file, sourceFile);
    };

    const handleDelete = async () => {
        if (!confirmDelete) return;
        setDeleteBusy(true);
        try {
            if (confirmDelete === "photo") await onRemovePhoto();
            else await onRemoveBanner();
            setConfirmDelete(null);
        } catch {
            // Keep the confirmation open when deletion fails; the page displays the error toast.
        } finally {
            setDeleteBusy(false);
        }
    };

    const menuClass = "absolute right-0 top-full z-[90] mt-2 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl";
    const menuAction = "flex w-full items-center gap-3 px-3.5 py-2.5 text-left text-sm font-medium text-slate-700 transition hover:bg-brand-soft hover:text-brand disabled:cursor-not-allowed disabled:opacity-40";

    return (
        <>
            <div className="relative z-20 rounded-2xl bg-white shadow-md">
                <div className="relative h-40 rounded-t-2xl bg-gradient-to-r from-brand via-brand-hover to-accent sm:h-44"
                    style={profileBannerSrc ? { backgroundImage: `url(${profileBannerSrc})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}>
                    <div className="absolute inset-0 rounded-t-2xl bg-slate-950/5" />
                    {!profileBannerSrc && (
                        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-t-2xl">
                            {bannerDoodles.map(({ Icon, left, top, rotate, size, opacity, key }) => (
                                <Icon key={key} size={size} strokeWidth={1.6}
                                    style={{ left: `${left}%`, top: `${top}%`, opacity, transform: `translate(-50%, -50%) rotate(${rotate}deg)` }}
                                    className="absolute text-white drop-shadow-sm" />
                            ))}
                            <div className="absolute inset-0 bg-gradient-to-r from-white/[0.03] via-transparent to-slate-950/[0.04]" />
                        </div>
                    )}
                    <div className="absolute bottom-5 right-5 z-[80]" ref={bannerMenuRef}>
                        <button type="button" onClick={() => setBannerMenuOpen(value => !value)} disabled={uploading}
                            aria-label="Profile banner options" aria-expanded={bannerMenuOpen}
                            className="relative z-10 rounded-full bg-white/95 p-3 text-brand shadow-lg backdrop-blur transition hover:scale-105 hover:bg-white disabled:opacity-60">
                            <Camera size={18} />
                        </button>
                        {bannerMenuOpen && (
                            <div className={menuClass}>
                                <p className="px-3.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Profile banner</p>
                                <button type="button" className={menuAction} onClick={() => { setBannerMenuOpen(false); bannerInputRef.current?.click(); }}><Upload size={16}/> Upload banner</button>
                                <button type="button" className={menuAction} disabled={!profileBannerSrc} onClick={() => openExistingEditor("banner")}><SlidersHorizontal size={16}/> Adjust or edit profile banner</button>
                                <button type="button" className={menuAction + " text-red-600 hover:bg-red-50 hover:text-red-700"} disabled={!profileBannerSrc || uploading} onClick={() => { setBannerMenuOpen(false); setConfirmDelete("banner"); }}><Trash2 size={16}/> Delete banner</button>
                                <div className="mx-3.5 my-1 border-t border-slate-100 pt-2">
                                    <p className="flex items-start gap-2 pb-1 text-xs leading-5 text-slate-500"><Info size={14} className="mt-0.5 shrink-0"/> PNG, JPG or WebP · Max 5 MB</p>
                                </div>
                            </div>
                        )}
                    </div>
                    <input ref={bannerInputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
                        onChange={event => { validateAndOpen(event.target.files?.[0], "banner"); event.currentTarget.value = ""; }} />
                </div>

                <div className="px-6 pb-7 sm:px-8">
                    <div className="-mt-10 flex flex-wrap items-end gap-5">
                        <div className="relative z-[80]">
                            <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-brand text-4xl font-bold text-white shadow-xl ring-4 ring-white">
                                {profileImageSrc ? <img src={profileImageSrc} alt="Profile" className="h-full w-full object-cover" /> : profile.fullName?.charAt(0).toUpperCase() || "U"}
                            </div>
                            <div className="absolute bottom-0 right-0" ref={photoMenuRef}>
                                <button type="button" onClick={() => setPhotoMenuOpen(value => !value)} disabled={uploading}
                                    aria-label="Profile picture options" aria-expanded={photoMenuOpen}
                                    className="flex size-10 items-center justify-center rounded-full border-[3px] border-white bg-white/95 text-brand shadow-lg backdrop-blur transition hover:scale-105 hover:bg-white disabled:opacity-60">
                                    <Camera size={18}/>
                                </button>
                                {photoMenuOpen && (
                                    <div className="absolute left-full top-0 z-[90] ml-2 w-60 max-w-[calc(100vw-7rem)] overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl">
                                        <p className="px-3.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Profile picture</p>
                                        <button type="button" className={menuAction} onClick={() => { setPhotoMenuOpen(false); photoInputRef.current?.click(); }}><Upload size={16}/> Upload profile pic</button>
                                        <button type="button" className={menuAction} disabled={!profileImageSrc} onClick={() => openExistingEditor("photo")}><SlidersHorizontal size={16}/> Adjust or edit profile pic</button>
                                        <button type="button" className={menuAction + " text-red-600 hover:bg-red-50 hover:text-red-700"} disabled={!profileImageSrc || uploading} onClick={() => { setPhotoMenuOpen(false); setConfirmDelete("photo"); }}><Trash2 size={16}/> Delete profile pic</button>
                                        <div className="mx-3.5 my-1 border-t border-slate-100 pt-2">
                                            <p className="flex items-start gap-2 pb-1 text-xs leading-5 text-slate-500"><Info size={14} className="mt-0.5 shrink-0"/> PNG, JPG or WebP · Max 2 MB</p>
                                        </div>
                                    </div>
                                )}
                            </div>
                            <input ref={photoInputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
                                onChange={event => { validateAndOpen(event.target.files?.[0], "photo"); event.currentTarget.value = ""; }} />
                        </div>

                        <div className="min-w-0 flex-1 pb-2">
                            <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{profile.fullName}</h1>
                            <p className="mt-1 break-all text-sm text-slate-500">{profile.email}</p>
                            <div className="mt-3 flex flex-wrap gap-2">
                                <span className="inline-flex items-center gap-2 rounded-full bg-brand-soft px-3 py-1.5 text-sm text-brand">{getRoleIcon(profile.role)}{formatRole(profile.role)}</span>
                                <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm ${profile.accountEnabled ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}><BadgeCheck size={16}/>{profile.accountEnabled ? "Active" : "Disabled"}</span>
                            </div>
                        </div>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center gap-3">
                        <button type="button" onClick={onEdit} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-brand/40 hover:bg-brand-soft hover:text-brand"><Pencil size={16}/> Edit Profile</button>
                    </div>
                </div>
            </div>

            {editor && <ProfileImageEditorModal source={editor.source} kind={editor.kind} onClose={() => setEditor(null)} onSave={saveEditedImage}/>}
            {confirmDelete && (
                <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm" onMouseDown={event => { if (event.target === event.currentTarget && !deleteBusy) setConfirmDelete(null); }}>
                    <section role="alertdialog" aria-modal="true" className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
                        <div className="flex size-11 items-center justify-center rounded-xl bg-red-50 text-red-600"><Trash2 size={20}/></div>
                        <h2 className="mt-4 text-lg font-semibold text-slate-900">Delete {confirmDelete === "photo" ? "profile picture" : "profile banner"}?</h2>
                        <p className="mt-2 text-sm leading-6 text-slate-500">This image will be removed from your profile. You can upload a new one at any time.</p>
                        <div className="mt-6 flex justify-end gap-2">
                            <button type="button" onClick={() => setConfirmDelete(null)} disabled={deleteBusy} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">Cancel</button>
                            <button type="button" onClick={() => void handleDelete()} disabled={deleteBusy} className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">{deleteBusy ? "Deleting..." : "Delete image"}</button>
                        </div>
                    </section>
                </div>
            )}
        </>
    );
}

function formatRole(role: string | null | undefined) {
    if (!role) return "User";
    return role.replace(/^ROLE_/, "").replace(/_/g, " ").toLowerCase().replace(/\b\w/g, char => char.toUpperCase());
}

function getRoleIcon(role: string | null | undefined) {
    if (role === "ROLE_STUDENT") return <GraduationCap size={16}/>;
    if (role === "ROLE_FACULTY") return <UserRound size={16}/>;
    return <BadgeCheck size={16}/>;
}
