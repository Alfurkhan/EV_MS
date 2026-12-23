import { useEffect, useRef, useState } from "react";
import type { Profile } from "../types/profile";
import {
    Camera,
    Check,
    Pencil,
    GraduationCap,
    BadgeCheck,
    UserRound,
    X,
    Trash2,
} from "lucide-react";

type Props = {
    profile: Profile;
    profileImageSrc?: string | null;
    onEdit: () => void;
    onUpload: (file: File) => Promise<void>;
    onRemovePhoto: () => Promise<void>;
    uploading?: boolean;
    onValidationError: (message: string) => void;
};

export default function ProfileCard({
    profile,
    profileImageSrc,
    onEdit,
    onUpload,
    onRemovePhoto,
    uploading = false,
    onValidationError,
}: Props) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);

    useEffect(() => () => {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
    }, [previewUrl]);

    const handleFileChange = (file?: File) => {
        if (!file) return;
        if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
            onValidationError("Choose a PNG, JPG, JPEG or WebP image.");
            return;
        }
        if (file.size > 2 * 1024 * 1024) {
            onValidationError("The profile picture must be 2 MB or smaller.");
            return;
        }
        setSelectedFile(file);
        setPreviewUrl(URL.createObjectURL(file));
    };

    const handleUpload = async () => {
        if (!selectedFile) return;
        try {
            await onUpload(selectedFile);
            setSelectedFile(null);
            setPreviewUrl(null);
            if (inputRef.current) inputRef.current.value = "";
        } catch {
            // The page displays the upload error; keep the preview so the user can retry.
        }
    };

    return (
        <div className="overflow-hidden rounded-2xl bg-white shadow-md transition-shadow duration-300 hover:shadow-lg">
            <div className="relative h-40 bg-gradient-to-r from-brand via-brand-hover to-accent">
                <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    disabled={uploading}
                    aria-label="Choose profile picture"
                    className="absolute bottom-5 right-5 rounded-full bg-white/95 p-3 text-brand shadow-lg backdrop-blur transition hover:scale-105 hover:bg-white disabled:opacity-60"
                >
                    <Camera size={18} />
                </button>
                <input
                    ref={inputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(event) => handleFileChange(event.target.files?.[0])}
                />
            </div>

            <div className="px-6 pb-7 sm:px-8">
                <div className="-mt-10 flex flex-wrap items-end gap-5">
                    <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-brand text-4xl font-bold text-white shadow-xl ring-4 ring-white">
                        {previewUrl || profileImageSrc ? (
                            <img
                                src={previewUrl || profileImageSrc || ""}
                                alt="Profile"
                                className="h-full w-full object-cover"
                            />
                        ) : (
                            profile.fullName?.charAt(0).toUpperCase() || "U"
                        )}
                    </div>

                    <div className="min-w-0 flex-1 pb-2">
                        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{profile.fullName}</h1>
                        <p className="mt-1 break-all text-sm text-slate-500">{profile.email}</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                            <span className="inline-flex items-center gap-2 rounded-full bg-brand-soft px-3 py-1.5 text-sm text-brand">
                                {getRoleIcon(profile.role)}
                                {formatRole(profile.role)}
                            </span>
                            <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm ${profile.accountEnabled ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                                <BadgeCheck size={16} />
                                {profile.accountEnabled ? "Active" : "Disabled"}
                            </span>
                        </div>
                    </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-3">
                    <button
                        type="button"
                        onClick={onEdit}
                        className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-brand/40 hover:bg-brand-soft hover:text-brand"
                    >
                        <Pencil size={16} /> Edit Profile
                    </button>
                    {profileImageSrc && !selectedFile && (
                        <button
                            type="button"
                            onClick={() => void onRemovePhoto()}
                            disabled={uploading}
                            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-60"
                        >
                            <Trash2 size={16} /> Remove photo
                        </button>
                    )}
                    {selectedFile && (
                        <>
                            <button
                                type="button"
                                onClick={() => void handleUpload()}
                                disabled={uploading}
                                className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-hover disabled:opacity-60"
                            >
                                <Check size={16} /> {uploading ? "Uploading..." : "Save photo"}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setSelectedFile(null);
                                    setPreviewUrl(null);
                                    if (inputRef.current) inputRef.current.value = "";
                                }}
                                disabled={uploading}
                                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
                            >
                                <X size={16} /> Cancel
                            </button>
                        </>
                    )}
                    <span className="text-xs text-slate-400">PNG, JPG or WebP · Max 2 MB</span>
                </div>
            </div>
        </div>
    );
}

function formatRole(role: string | null | undefined) {
    if (!role) return "User";
    return role.replace(/^ROLE_/, "").replace(/_/g, " ").toLowerCase()
        .replace(/\b\w/g, (char) => char.toUpperCase());
}

function getRoleIcon(role: string | null | undefined) {
    if (role === "ROLE_STUDENT") return <GraduationCap size={16} />;
    if (role === "ROLE_FACULTY") return <UserRound size={16} />;
    return <BadgeCheck size={16} />;
}
