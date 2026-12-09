import { useCallback, useEffect, useMemo, useState } from "react";
import {
    ArrowLeft, BookOpen, CalendarDays, Check, ChevronRight, FileText,
    Plus, RefreshCw, Search, Trash2, Undo2, UploadCloud, X,
} from "lucide-react";
import toast from "react-hot-toast";
import { getActiveAcademicYear, type AcademicYear } from "../../academic/services/academicYearService";
import { getMyAssignmentClasses } from "../../timetable/services/timetableService";
import type { Timetable } from "../../timetable/types/timetable";
import {
    getSyllabusForAssignment, previewSyllabus, saveSyllabus, setSyllabusTopicCompletion,
    type Syllabus, type SyllabusImportPreview,
} from "../services/syllabusService";

type TeachingAssignment = {
    key: string;
    academicYearId: number;
    academicYearName: string;
    gradeId: number;
    gradeName: string;
    sectionId: number;
    sectionName: string;
    subjectId: number;
    subjectName: string;
    subjectCode: string;
};

type StatusFilter = "ALL" | "PENDING" | "COMPLETED";

function groupAssignments(entries: Timetable[]): TeachingAssignment[] {
    const grouped = new Map<string, TeachingAssignment>();
    entries.filter((entry) => entry.active && entry.status === "APPROVED").forEach((entry) => {
        const key = [entry.academicYearId, entry.gradeId, entry.sectionId, entry.subjectId].join(":");
        if (!grouped.has(key)) {
            grouped.set(key, {
                key,
                academicYearId: entry.academicYearId,
                academicYearName: entry.academicYearName,
                gradeId: entry.gradeId,
                gradeName: entry.gradeName,
                sectionId: entry.sectionId,
                sectionName: entry.sectionName,
                subjectId: entry.subjectId,
                subjectName: entry.subjectName,
                subjectCode: entry.subjectCode,
            });
        }
    });
    return Array.from(grouped.values()).sort((a, b) =>
        a.subjectName.localeCompare(b.subjectName) ||
        a.gradeName.localeCompare(b.gradeName) ||
        a.sectionName.localeCompare(b.sectionName),
    );
}

function formatFileSize(bytes: number) {
    return bytes < 1024 * 1024 ? (bytes / 1024).toFixed(0) + " KB" : (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

export default function FacultyMySubjectsPage() {
    const [academicYear, setAcademicYear] = useState<AcademicYear | null>(null);
    const [assignments, setAssignments] = useState<TeachingAssignment[]>([]);
    const [selected, setSelected] = useState<TeachingAssignment | null>(null);
    const [syllabus, setSyllabus] = useState<Syllabus | null>(null);
    const [syllabusLoading, setSyllabusLoading] = useState(false);
    const [loading, setLoading] = useState(true);
    const [syllabusFile, setSyllabusFile] = useState<File | null>(null);
    const [preview, setPreview] = useState<SyllabusImportPreview | null>(null);
    const [topics, setTopics] = useState<string[]>([]);
    const [extracting, setExtracting] = useState(false);
    const [saving, setSaving] = useState(false);
    const [resetProgress, setResetProgress] = useState(false);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
    const [updatingTopicId, setUpdatingTopicId] = useState<number | null>(null);

    const load = useCallback(async (showSuccess = false) => {
        setLoading(true);
        try {
            const [year, classes] = await Promise.all([getActiveAcademicYear(), getMyAssignmentClasses()]);
            setAcademicYear(year);
            setAssignments(groupAssignments(classes).filter((item) => item.academicYearId === year.id));
            if (showSuccess) toast.success("Teaching assignments refreshed.");
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not load your current academic year and teaching assignments.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { void load(); }, [load]);

    const openAssignment = async (assignment: TeachingAssignment) => {
        setSelected(assignment);
        setSyllabus(null);
        setPreview(null);
        setTopics([]);
        setSyllabusFile(null);
        setSearch("");
        setStatusFilter("ALL");
        setResetProgress(false);
        setSyllabusLoading(true);
        try {
            setSyllabus(await getSyllabusForAssignment(
                assignment.academicYearId, assignment.gradeId, assignment.sectionId, assignment.subjectId,
            ));
        } catch (error: any) {
            if (error?.response?.status !== 404) {
                toast.error(error?.response?.data?.message ?? "Could not load this syllabus tracker.");
            }
        } finally {
            setSyllabusLoading(false);
        }
    };

    const chooseFile = (file: File | null) => {
        setSyllabusFile(file);
        setPreview(null);
        setTopics([]);
    };

    const extract = async () => {
        if (!syllabusFile) {
            toast.error("Choose a syllabus PDF first.");
            return;
        }
        setExtracting(true);
        try {
            const result = await previewSyllabus(syllabusFile);
            setPreview(result);
            setTopics(result.topics);
            if (result.topics.length) toast.success(result.detectedTopicCount + " topic(s) extracted. Review them before saving.");
            else toast("No topics were detected. You can add them manually.");
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not extract topics from this syllabus.");
        } finally {
            setExtracting(false);
        }
    };

    const save = async () => {
        if (!selected || !syllabusFile || topics.filter((topic) => topic.trim()).length === 0) {
            toast.error("Choose a syllabus PDF and add at least one topic.");
            return;
        }
        setSaving(true);
        try {
            const saved = await saveSyllabus(
                {
                    academicYearId: selected.academicYearId,
                    gradeId: selected.gradeId,
                    sectionId: selected.sectionId,
                    subjectId: selected.subjectId,
                },
                syllabusFile,
                topics.map((topic) => topic.trim()).filter(Boolean),
                resetProgress,
            );
            setSyllabus(saved);
            setPreview(null);
            setSyllabusFile(null);
            setTopics([]);
            setResetProgress(false);
            toast.success("Syllabus saved and tracker updated.");
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not save this syllabus.");
        } finally {
            setSaving(false);
        }
    };

    const toggleTopic = async (topicId: number, completed: boolean) => {
        if (!syllabus) return;
        setUpdatingTopicId(topicId);
        try {
            const updated = await setSyllabusTopicCompletion(topicId, completed);
            setSyllabus((current) => current ? {
                ...current,
                completedTopics: current.completedTopics + (completed ? 1 : -1),
                topics: current.topics.map((topic) => topic.id === topicId ? updated : topic),
            } : current);
            toast.success(completed ? "Topic marked as completed." : "Topic completion undone.");
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not update topic status.");
        } finally {
            setUpdatingTopicId(null);
        }
    };

    const filteredTopics = useMemo(() => {
        if (!syllabus) return [];
        const query = search.trim().toLowerCase();
        return syllabus.topics.filter((topic) =>
            (!query || topic.title.toLowerCase().includes(query)) &&
            (statusFilter === "ALL" || (statusFilter === "COMPLETED" ? topic.completed : !topic.completed)),
        );
    }, [syllabus, search, statusFilter]);

    if (selected) {
        const progress = syllabus && syllabus.totalTopics > 0
            ? Math.round((syllabus.completedTopics / syllabus.totalTopics) * 100) : 0;
        return (
            <div className="space-y-6">
                <button type="button" onClick={() => setSelected(null)}
                    className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-brand transition hover:bg-brand-soft">
                    <ArrowLeft size={16} /> Back to My Subjects
                </button>

                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
                    <div className="flex flex-col gap-4 border-l-4 border-brand px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                        <div className="min-w-0">
                            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand">Teaching assignment</p>
                            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{selected.subjectName}</h1>
                            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
                                <span className="font-semibold text-slate-700 dark:text-slate-200">{selected.subjectCode}</span>
                                <span className="text-slate-300 dark:text-slate-600">·</span>
                                <span>{selected.gradeName}</span>
                                <span className="text-slate-300 dark:text-slate-600">·</span>
                                <span>{selected.sectionName}</span>
                                <span className="text-slate-300 dark:text-slate-600">·</span>
                                <span>{selected.academicYearName}</span>
                            </div>
                        </div>
                        <span className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full border border-brand/20 bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand">
                            <span className="h-1.5 w-1.5 rounded-full bg-brand" /> Active assignment
                        </span>
                    </div>
                </section>

                {syllabusLoading ? (
                    <div className="h-48 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
                ) : (
                    <>
                        <div className="flex flex-wrap items-end justify-between gap-3">
                            <div>
                                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Manual Syllabus Tracker</h2>
                                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                                    Upload a syllabus, review its extracted topics and track classroom progress.
                                </p>
                            </div>
                            {syllabus && <span className="rounded-full border border-brand/20 bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand">{syllabus.totalTopics} topics</span>}
                        </div>

                        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
                            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5 dark:border-slate-700 dark:bg-slate-800/40">
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-brand shadow-sm dark:bg-slate-800"><UploadCloud size={20} /></div>
                                        <div>
                                            <p className="font-semibold text-slate-800 dark:text-slate-100">{syllabus ? "Replace syllabus" : "Upload syllabus"}</p>
                                            <p className="text-xs text-slate-500 dark:text-slate-400">Searchable PDF · Maximum 25 MB</p>
                                        </div>
                                    </div>
                                    <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-hover focus-within:outline-none focus-within:ring-2 focus-within:ring-brand focus-within:ring-offset-2 dark:focus-within:ring-offset-slate-900">
                                        <FileText size={16} /> Choose PDF
                                        <input type="file" accept=".pdf,application/pdf" className="sr-only"
                                            onChange={(event) => chooseFile(event.target.files?.[0] ?? null)} />
                                    </label>
                                </div>
                                {syllabusFile && (
                                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900">
                                        <span className="min-w-0 truncate font-medium text-slate-700 dark:text-slate-200">{syllabusFile.name} · {formatFileSize(syllabusFile.size)}</span>
                                        <button type="button" onClick={() => chooseFile(null)} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"><X size={16} /></button>
                                    </div>
                                )}
                                {syllabusFile && (
                                    <div className="mt-3 flex flex-wrap gap-2">
                                        <button type="button" onClick={() => void extract()} disabled={extracting}
                                            className="inline-flex items-center gap-2 rounded-lg border border-brand/30 bg-white px-4 py-2 text-sm font-semibold text-brand transition hover:bg-brand-soft disabled:opacity-50 dark:bg-slate-900">
                                            <RefreshCw size={15} className={extracting ? "animate-spin" : ""} />
                                            {extracting ? "Extracting topics…" : "Extract syllabus topics"}
                                        </button>
                                        <button type="button" disabled={extracting}
                                            onClick={() => {
                                                setPreview({ sourceFilename: syllabusFile.name, detectedTopicCount: 0, topics: [], warnings: ["Add or edit the topic list manually before saving."] });
                                                setTopics([]);
                                            }}
                                            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
                                            Enter topics manually
                                        </button>
                                    </div>
                                )}
                                {syllabus && (
                                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                                        Current file: {syllabus.sourceName} · {formatFileSize(syllabus.sourceSize)}. Existing completion is preserved for matching topic names unless you choose to reset it.
                                    </p>
                                )}
                            </div>

                            {preview && (
                                <div className="mt-5 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div>
                                            <h3 className="font-semibold text-slate-900 dark:text-slate-100">Review extracted topics</h3>
                                            <p className="text-xs text-slate-500 dark:text-slate-400">{preview.detectedTopicCount} detected · Edit, remove or add topics before saving.</p>
                                        </div>
                                        <button type="button" onClick={() => setTopics((items) => [...items, ""])}
                                            className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium text-brand hover:bg-brand-soft"><Plus size={15} /> Add topic</button>
                                    </div>
                                    {preview.warnings.map((warning, index) => (
                                        <p key={index} className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-900/20 dark:text-amber-200">{warning}</p>
                                    ))}
                                    <div className="max-h-80 space-y-2 overflow-y-auto">
                                        {topics.map((topic, index) => (
                                            <div key={index} className="flex items-center gap-2">
                                                <span className="w-8 shrink-0 text-center text-xs font-semibold text-slate-400">{index + 1}</span>
                                                <input value={topic} onChange={(event) => setTopics((items) => items.map((item, i) => i === index ? event.target.value : item))}
                                                    placeholder="Enter topic name" className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
                                                <button type="button" onClick={() => setTopics((items) => items.filter((_, i) => i !== index))}
                                                    aria-label="Remove topic" className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20"><Trash2 size={15} /></button>
                                            </div>
                                        ))}
                                    </div>
                                    {syllabus && (
                                        <label className="flex items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
                                            <input type="checkbox" checked={resetProgress} onChange={(event) => setResetProgress(event.target.checked)} className="mt-0.5 accent-[var(--ev-primary)]" />
                                            <span><strong className="font-semibold">Reset existing progress</strong><span className="block text-xs text-slate-500 dark:text-slate-400">If unchecked, completion is retained for topics with matching names.</span></span>
                                        </label>
                                    )}
                                    <div className="flex flex-wrap justify-end gap-2">
                                        <button type="button" onClick={() => { setPreview(null); setTopics([]); }} className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">Cancel</button>
                                        <button type="button" onClick={() => void save()} disabled={saving || topics.every((topic) => !topic.trim())}
                                            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-hover disabled:opacity-50">
                                            {saving ? "Saving…" : syllabus ? "Replace syllabus" : "Save syllabus"}
                                        </button>
                                    </div>
                                </div>
                            )}
                        </section>

                        {syllabus && (
                            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Syllabus Progress</h2>
                                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{syllabus.completedTopics} of {syllabus.totalTopics} topics completed</p>
                                    </div>
                                    <span className="text-xl font-bold text-brand">{progress}%</span>
                                </div>
                                <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                    <div className="h-full rounded-full bg-brand transition-all" style={{ width: progress + "%" }} />
                                </div>

                                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <h3 className="font-semibold text-slate-900 dark:text-slate-100">Topic Index</h3>
                                    <div className="relative w-full sm:max-w-xs">
                                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search topics…"
                                            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
                                    </div>
                                </div>
                                <div className="mt-3 flex flex-wrap gap-2">
                                    {(["ALL", "PENDING", "COMPLETED"] as StatusFilter[]).map((filter) => (
                                        <button key={filter} type="button" onClick={() => setStatusFilter(filter)}
                                            className={statusFilter === filter
                                                ? "rounded-full bg-brand px-3 py-1.5 text-xs font-semibold text-white"
                                                : "rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-brand-soft hover:text-brand dark:bg-slate-800 dark:text-slate-300"}>
                                            {filter === "ALL" ? "All topics" : filter === "PENDING" ? "Pending" : "Completed"}
                                        </button>
                                    ))}
                                </div>
                                <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                                    <div className="overflow-x-auto">
                                        <table className="w-full min-w-[520px] text-left text-sm">
                                            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                                <tr><th className="w-16 px-4 py-3">S.No.</th><th className="px-4 py-3">Topic / Chapter</th><th className="w-48 px-4 py-3 text-right">Status</th></tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                {filteredTopics.map((topic) => (
                                                    <tr key={topic.id} className="transition hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                                        <td className="px-4 py-3 font-medium text-slate-400">{topic.position}</td>
                                                        <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-200">{topic.title}</td>
                                                        <td className="px-4 py-3 text-right">
                                                            {topic.completed ? (
                                                                <span className="inline-flex items-center gap-2">
                                                                    <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"><Check size={12} className="mr-1 inline" />Completed</span>
                                                                    <button type="button" disabled={updatingTopicId === topic.id} onClick={() => void toggleTopic(topic.id, false)}
                                                                        className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-brand hover:bg-brand-soft disabled:opacity-50"><Undo2 size={13} />Undo</button>
                                                                </span>
                                                            ) : (
                                                                <button type="button" disabled={updatingTopicId === topic.id} onClick={() => void toggleTopic(topic.id, true)}
                                                                    className="rounded-full border border-brand/30 px-3 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand hover:text-white disabled:opacity-50">
                                                                    {updatingTopicId === topic.id ? "Updating…" : "Complete"}
                                                                </button>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                                {filteredTopics.length === 0 && (
                                                    <tr><td colSpan={3} className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                                                        {search ? "No topics match your search." : "No topics in this filter."}
                                                    </td></tr>
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </section>
                        )}

                        {!syllabus && !preview && (
                            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center dark:border-slate-700 dark:bg-slate-900">
                                <BookOpen className="mx-auto h-9 w-9 text-brand" />
                                <h3 className="mt-3 font-semibold text-slate-900 dark:text-slate-100">No syllabus uploaded yet</h3>
                                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Upload the syllabus PDF above to create this class's topic tracker.</p>
                            </div>
                        )}
                    </>
                )}
            </div>
        );
    }

    return (
        <div className="space-y-7">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">My Subjects</h1>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">View your approved teaching assignments and manage each class syllabus.</p>
                </div>
                <button type="button" onClick={() => void load(true)} disabled={loading}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition hover:border-brand hover:bg-brand-soft hover:text-brand disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                    <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh
                </button>
            </div>

            <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-5 dark:border-slate-700 dark:bg-slate-900">
                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand"><CalendarDays size={19} /></div>
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Current Academic Year</p>
                        <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">{loading ? "Loading…" : academicYear?.name ?? "Not available"}</p>
                    </div>
                </div>
                <span className="inline-flex w-fit items-center rounded-full border border-brand/20 bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand">{loading ? "Loading" : academicYear?.active ? "Active" : "Unavailable"}</span>
            </section>

            <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">My Teaching Assignments</h2>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Each card represents one subject, grade and section combination.</p>
                </div>
                <span className="text-sm font-medium text-slate-500 dark:text-slate-400">{assignments.length} {assignments.length === 1 ? "assignment" : "assignments"}</span>
            </div>

            {loading ? (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{[1, 2, 3].map((item) => <div key={item} className="h-56 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />)}</div>
            ) : assignments.length === 0 ? (
                <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 text-center dark:border-slate-700 dark:bg-slate-900">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-soft text-brand"><BookOpen size={25} /></div>
                    <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-100">No approved assignments for this academic year</h3>
                    <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">Your approved and active subject assignments will appear here when they are assigned by the school.</p>
                </div>
            ) : (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {assignments.map((assignment) => (
                        <button key={assignment.key} type="button" onClick={() => void openAssignment(assignment)}
                            className="group rounded-2xl border border-slate-200/90 bg-white p-5 text-left shadow-sm transition duration-200 hover:border-brand/35 hover:bg-slate-50/70 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-brand/50 dark:hover:bg-slate-800/70 dark:focus:ring-offset-slate-950">
                            <div className="flex items-start justify-between gap-3">
                                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft text-brand transition group-hover:bg-brand group-hover:text-white"><BookOpen size={21} /></div>
                                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">Active</span>
                            </div>
                            <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-slate-100">{assignment.subjectName}</h3>
                            <p className="mt-1 text-sm font-medium text-brand">{assignment.subjectCode}</p>
                            <div className="mt-4"><span className="inline-flex max-w-full items-center rounded-full bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand">{assignment.gradeName} · {assignment.sectionName}</span></div>
                            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                                <span>Open syllabus tracker</span><ChevronRight size={17} className="text-brand transition group-hover:translate-x-1" />
                            </div>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
