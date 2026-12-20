import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Eye, FileText, Globe, Link2, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import toast from "react-hot-toast";
import {
    addFacultyLearningResourceLink,
    deleteFacultyLearningResource,
    getFacultyLearningResourceFile,
    getFacultyLearningResources,
    setFacultyLearningResourcePublication,
    updateFacultyLearningResource,
    uploadFacultyLearningResource,
    type LearningResource,
} from "../services/learningResourceService";

type Props = {
    syllabusId: number;
    unitId: number;
    unitTitle: string;
    unitCompleted: boolean;
};

const MAX_FILE_BYTES = 25 * 1024 * 1024;

function formatSize(bytes: number | null) {
    if (bytes == null) return "";
    return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function FacultyLearningResourcesPanel({ syllabusId, unitId, unitTitle, unitCompleted }: Props) {
    const [expanded, setExpanded] = useState(false);
    const [resources, setResources] = useState<LearningResource[]>([]);
    const [loading, setLoading] = useState(false);
    const [showForm, setShowForm] = useState(false);
    const [resourceType, setResourceType] = useState<"FILE" | "LINK">("FILE");
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [url, setUrl] = useState("");
    const [file, setFile] = useState<File | null>(null);
    const [saving, setSaving] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [editTitle, setEditTitle] = useState("");
    const [editDescription, setEditDescription] = useState("");
    const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [previewName, setPreviewName] = useState("");

    const load = useCallback(async () => {
        setLoading(true);
        try {
            setResources(await getFacultyLearningResources(syllabusId, unitId));
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not load learning resources.");
        } finally {
            setLoading(false);
        }
    }, [syllabusId, unitId]);

    // Load resources on mount so the button count is correct immediately,
    // including after a page refresh when the panel is still collapsed.
    useEffect(() => {
        void load();
    }, [load]);

    useEffect(() => () => {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
    }, [previewUrl]);

    const resetForm = () => {
        setTitle("");
        setDescription("");
        setUrl("");
        setFile(null);
        setShowForm(false);
    };

    const submit = async () => {
        if (!title.trim()) {
            toast.error("Enter a title for this learning resource.");
            return;
        }
        if (resourceType === "FILE" && !file) {
            toast.error("Choose a file to upload.");
            return;
        }
        if (file && file.size > MAX_FILE_BYTES) {
            toast.error("Each file must be 25 MB or smaller.");
            return;
        }
        if (resourceType === "LINK" && !url.trim()) {
            toast.error("Enter the learning resource URL.");
            return;
        }
        setSaving(true);
        try {
            if (resourceType === "FILE" && file) {
                await uploadFacultyLearningResource(syllabusId, unitId, title.trim(), description, file);
            } else {
                await addFacultyLearningResourceLink(syllabusId, unitId, title.trim(), description, url.trim());
            }
            toast.success("Learning resource saved as a draft.");
            resetForm();
            await load();
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not save this learning resource.");
        } finally {
            setSaving(false);
        }
    };

    const saveEdit = async (resourceId: number) => {
        if (!editTitle.trim()) {
            toast.error("Resource title is required.");
            return;
        }
        try {
            await updateFacultyLearningResource(resourceId, editTitle.trim(), editDescription);
            setEditingId(null);
            await load();
            toast.success("Learning resource updated.");
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not update this resource.");
        }
    };

    const togglePublication = async (resource: LearningResource) => {
        try {
            const updated = await setFacultyLearningResourcePublication(resource.id, resource.status !== "PUBLISHED");
            setResources((items) => items.map((item) => item.id === updated.id ? updated : item));
            toast.success(updated.status === "PUBLISHED" ? "Resource published for students." : "Resource unpublished.");
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not update publication status.");
        }
    };

    const remove = async (resourceId: number) => {
        try {
            await deleteFacultyLearningResource(resourceId);
            setPendingDeleteId(null);
            await load();
            toast.success("Learning resource deleted.");
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not delete this resource.");
        }
    };

    const openFile = async (resource: LearningResource) => {
        try {
            const blob = await getFacultyLearningResourceFile(resource.id);
            const objectUrl = URL.createObjectURL(blob);
            if (resource.contentType === "application/pdf" || resource.contentType?.startsWith("image/")) {
                setPreviewUrl(objectUrl);
                setPreviewName(resource.originalFileName ?? resource.title);
            } else {
                const anchor = document.createElement("a");
                anchor.href = objectUrl;
                anchor.download = resource.originalFileName ?? resource.title;
                document.body.appendChild(anchor);
                anchor.click();
                anchor.remove();
                URL.revokeObjectURL(objectUrl);
            }
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not open this file.");
        }
    };

    return (
        <div className="w-full min-w-0">
            <button type="button" onClick={() => setExpanded((value) => !value)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-brand/20 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-brand shadow-sm transition hover:bg-brand-soft">
                <FileText size={13} /> Learning materials
                <span className="rounded-full bg-brand-soft px-1.5 py-0.5 text-[10px]">{resources.length}</span>
                <span aria-hidden="true">{expanded ? "−" : "+"}</span>
            </button>

            {expanded && (
                <div className="relative mt-3 w-full min-w-0 rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm sm:p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h4 className="text-sm font-bold text-slate-900">Learning materials · {unitTitle}</h4>
                            <p className="mt-0.5 text-[11px] text-slate-500">Shared with faculty assigned to this class and subject. Students see published resources only.</p>
                        </div>
                        <button type="button" onClick={() => setShowForm((value) => !value)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-hover">
                            <Plus size={14} /> Add resource
                        </button>
                    </div>

                    {showForm && (
                        <div className="mt-3 rounded-lg border border-brand/20 bg-brand-soft/30 p-3">
                            <div className="flex flex-wrap gap-2">
                                <button type="button" onClick={() => setResourceType("FILE")}
                                    className={resourceType === "FILE" ? "rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white" : "rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600"}><Upload size={12} className="mr-1 inline"/>File</button>
                                <button type="button" onClick={() => setResourceType("LINK")}
                                    className={resourceType === "LINK" ? "rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white" : "rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600"}><Link2 size={12} className="mr-1 inline"/>Link / video</button>
                            </div>
                            <div className="mt-3 grid gap-2 sm:grid-cols-2">
                                <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} placeholder="Resource title"
                                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand"/>
                                {resourceType === "FILE" ? (
                                    <label className="flex min-w-0 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 transition hover:border-brand/40 hover:bg-brand-soft/30 focus-within:ring-2 focus-within:ring-brand/20">
                                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50">
                                            <Upload size={12}/> Choose File
                                        </span>
                                        <span className="min-w-0 truncate text-slate-500">{file?.name ?? "No file chosen"}</span>
                                        <input type="file" accept=".pdf,.docx,.pptx,.jpg,.jpeg,.png,.txt" onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                                            className="sr-only"/>
                                    </label>
                                ) : (
                                    <input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://..."
                                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand"/>
                                )}
                            </div>
                            <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} rows={2}
                                placeholder="Short description (optional)" className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand"/>
                            <div className="mt-2 flex items-center justify-between gap-2">
                                <span className="text-[10px] text-slate-500">{resourceType === "FILE" ? "PDF, DOCX, PPTX, JPG, PNG or TXT · Max 25 MB" : "Only HTTP or HTTPS links are accepted."}</span>
                                <div className="flex gap-2">
                                    <button type="button" onClick={resetForm} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
                                    <button type="button" disabled={saving} onClick={() => void submit()} className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">{saving ? "Saving…" : "Save draft"}</button>
                                </div>
                            </div>
                        </div>
                    )}

                    {loading ? <div className="mt-4 h-16 animate-pulse rounded-lg bg-slate-100"/> : resources.length === 0 ? (
                        <p className="mt-4 rounded-lg bg-slate-50 px-3 py-5 text-center text-xs text-slate-500">No learning materials have been added to this unit yet.</p>
                    ) : (
                        <div className="mt-3 space-y-2">
                            {resources.map((resource) => (
                                <div key={resource.id} className="rounded-lg border border-slate-100 p-3">
                                    {editingId === resource.id ? (
                                        <div className="space-y-2">
                                            <input value={editTitle} onChange={(event) => setEditTitle(event.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"/>
                                            <textarea value={editDescription} onChange={(event) => setEditDescription(event.target.value)} rows={2} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"/>
                                            <div className="flex justify-end gap-2">
                                                <button type="button" onClick={() => setEditingId(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs">Cancel</button>
                                                <button type="button" onClick={() => void saveEdit(resource.id)} className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white">Save</button>
                                            </div>
                                        </div>
                                    ) : (
                                        <>
                                            <div className="flex flex-wrap items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        {resource.resourceType === "FILE" ? <FileText size={14} className="text-brand"/> : <Globe size={14} className="text-brand"/>}
                                                        <p className="text-sm font-semibold text-slate-800">{resource.title}</p>
                                                        <span className={resource.status === "PUBLISHED" ? "rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700" : "rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700"}>{resource.status === "PUBLISHED" ? "Published" : "Draft"}</span>
                                                    </div>
                                                    {resource.description && <p className="mt-1 text-xs text-slate-600">{resource.description}</p>}
                                                    <p className="mt-1 text-[10px] text-slate-400">Added by {resource.facultyName || "Faculty"}{resource.originalFileName ? ` · ${resource.originalFileName} · ${formatSize(resource.fileSize)}` : ""}</p>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    {resource.resourceType === "FILE" ? (
                                                        <button type="button" onClick={() => void openFile(resource)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50">
                                                            {resource.contentType === "application/pdf" || resource.contentType?.startsWith("image/") ? <Eye size={12}/> : <Download size={12}/>}
                                                            {resource.contentType === "application/pdf" || resource.contentType?.startsWith("image/") ? "Preview" : "Download"}
                                                        </button>
                                                    ) : (
                                                        <a href={resource.externalUrl ?? "#"} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50">Open link</a>
                                                    )}
                                                    {resource.ownedByCurrentFaculty && (
                                                        <>
                                                            <button type="button" onClick={() => { setEditingId(resource.id); setEditTitle(resource.title); setEditDescription(resource.description ?? ""); }}
                                                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" title="Edit"><Pencil size={13}/></button>
                                                            <button type="button" onClick={() => setPendingDeleteId(resource.id)}
                                                                className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50" title="Delete"><Trash2 size={13}/></button>
                                                            {resource.status === "PUBLISHED" || unitCompleted ? (
                                                                <button type="button" onClick={() => void togglePublication(resource)}
                                                                    className="rounded-lg border border-brand/20 px-2.5 py-1.5 text-[11px] font-semibold text-brand hover:bg-brand-soft">
                                                                    {resource.status === "PUBLISHED" ? "Unpublish" : "Publish"}
                                                                </button>
                                                            ) : (
                                                                <span className="text-[10px] text-amber-700">Complete unit to publish</span>
                                                            )}
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                            {pendingDeleteId === resource.id && (
                                                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-rose-50 px-3 py-2">
                                                    <span className="text-xs text-rose-800">Delete this resource permanently?</span>
                                                    <span className="flex gap-2">
                                                        <button type="button" onClick={() => setPendingDeleteId(null)} className="rounded-md border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">Keep</button>
                                                        <button type="button" onClick={() => void remove(resource.id)} className="rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white">Delete</button>
                                                    </span>
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {previewUrl && createPortal(
                <div className="fixed inset-x-0 bottom-0 top-20 z-[10000] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6" role="presentation">
                    <section role="dialog" aria-modal="true" aria-label="Learning resource preview" className="flex h-full max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
                        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-4 py-3">
                            <p className="truncate text-sm font-semibold text-slate-800">{previewName}</p>
                            <button type="button" onClick={() => { URL.revokeObjectURL(previewUrl); setPreviewUrl(null); }} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close preview"><X size={18}/></button>
                        </div>
                        <iframe title={previewName} src={previewUrl} className="min-h-0 flex-1 bg-slate-100"/>
                    </section>
                </div>,
                document.body
            )}
        </div>
    );
}
