import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, BookOpen, CalendarDays, ChevronRight, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import { getActiveAcademicYear, type AcademicYear } from "../features/academic/services/academicYearService";
import { getMyAssignmentClasses } from "../features/timetable/services/timetableService";
import type { Timetable } from "../features/timetable/types/timetable";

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
    active: boolean;
};

function groupAssignments(entries: Timetable[]): TeachingAssignment[] {
    const grouped = new Map<string, TeachingAssignment>();

    entries
        .filter((entry) => entry.active && entry.status === "APPROVED")
        .forEach((entry) => {
            const key = [
                entry.academicYearId,
                entry.gradeId,
                entry.sectionId,
                entry.subjectId,
            ].join(":");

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
                    active: entry.active,
                });
            }
        });

    return Array.from(grouped.values()).sort((a, b) =>
        a.subjectName.localeCompare(b.subjectName) ||
        a.gradeName.localeCompare(b.gradeName) ||
        a.sectionName.localeCompare(b.sectionName),
    );
}

export default function FacultyMySubjectsPage() {
    const [academicYear, setAcademicYear] = useState<AcademicYear | null>(null);
    const [assignments, setAssignments] = useState<TeachingAssignment[]>([]);
    const [selected, setSelected] = useState<TeachingAssignment | null>(null);
    const [loading, setLoading] = useState(true);

    const load = useCallback(async (showSuccess = false) => {
        setLoading(true);
        try {
            const [year, classes] = await Promise.all([
                getActiveAcademicYear(),
                getMyAssignmentClasses(),
            ]);
            setAcademicYear(year);
            setAssignments(
                groupAssignments(classes).filter((item) => item.academicYearId === year.id),
            );
            if (selected && selected.academicYearId !== year.id) setSelected(null);
            if (showSuccess) toast.success("Teaching assignments refreshed.");
        } catch (error: any) {
            toast.error(
                error?.response?.data?.message ??
                    "Could not load your current academic year and teaching assignments.",
            );
        } finally {
            setLoading(false);
        }
    }, [selected]);

    useEffect(() => {
        void load();
    }, [load]);

    const subjectCount = useMemo(() => assignments.length, [assignments.length]);

    if (selected) {
        return (
            <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <button
                            type="button"
                            onClick={() => setSelected(null)}
                            className="mb-3 inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-brand transition hover:bg-brand-soft"
                        >
                            <ArrowLeft size={16} />
                            Back to My Subjects
                        </button>
                        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                            {selected.subjectName}
                        </h1>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            {selected.subjectCode} · {selected.gradeName} · {selected.sectionName} · {selected.academicYearName}
                        </p>
                    </div>
                    <span className="rounded-full bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand">
                        Active teaching assignment
                    </span>
                </div>
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900">
                    <div className="flex items-start gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                            <BookOpen size={21} />
                        </div>
                        <div>
                            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                                Manual Syllabus Tracker
                            </h2>
                            <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">
                                The syllabus and topic tracker for this specific grade and section will be managed here.
                                Each teaching assignment keeps its own syllabus and completion progress.
                            </p>
                        </div>
                    </div>
                    <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center dark:border-slate-700 dark:bg-slate-800/50">
                        <BookOpen className="mx-auto h-9 w-9 text-brand" />
                        <h3 className="mt-3 font-semibold text-slate-800 dark:text-slate-100">
                            Syllabus workspace
                        </h3>
                        <p className="mx-auto mt-1 max-w-lg text-sm text-slate-500 dark:text-slate-400">
                            The syllabus upload, extraction review and topic completion tools are being connected to the
                            existing Quiz & Exams document-processing workflow.
                        </p>
                    </div>
                </section>
            </div>
        );
    }

    return (
        <div className="space-y-7">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">My Subjects</h1>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        View your approved teaching assignments and manage each class syllabus.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => void load(true)}
                    disabled={loading}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition hover:border-brand hover:bg-brand-soft hover:text-brand disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                    <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
                    Refresh
                </button>
            </div>

            <section className="flex flex-col gap-3 rounded-2xl border border-brand/20 bg-brand-soft/50 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-brand shadow-sm dark:bg-slate-900">
                        <CalendarDays size={19} />
                    </div>
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Current Academic Year
                        </p>
                        <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">
                            {loading ? "Loading…" : academicYear?.name ?? "Not available"}
                        </p>
                    </div>
                </div>
                <span className="inline-flex w-fit items-center rounded-full bg-brand px-3 py-1.5 text-xs font-semibold text-white">
                    {loading ? "Loading" : academicYear?.active ? "Active" : "Unavailable"}
                </span>
            </section>

            <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">My Teaching Assignments</h2>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        Each card represents one subject, grade and section combination.
                    </p>
                </div>
                <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                    {subjectCount} {subjectCount === 1 ? "assignment" : "assignments"}
                </span>
            </div>

            {loading ? (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {[1, 2, 3].map((item) => (
                        <div key={item} className="h-56 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
                    ))}
                </div>
            ) : assignments.length === 0 ? (
                <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 text-center dark:border-slate-700 dark:bg-slate-900">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-soft text-brand">
                        <BookOpen size={25} />
                    </div>
                    <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
                        No approved assignments for this academic year
                    </h3>
                    <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
                        Your approved and active subject assignments will appear here when they are assigned by the school.
                    </p>
                </div>
            ) : (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {assignments.map((assignment) => (
                        <button
                            key={assignment.key}
                            type="button"
                            onClick={() => setSelected(assignment)}
                            className="group rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-brand/60 dark:focus:ring-offset-slate-950"
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft text-brand transition group-hover:bg-brand group-hover:text-white">
                                    <BookOpen size={21} />
                                </div>
                                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                                    Active
                                </span>
                            </div>
                            <h3 className="mt-5 text-xl font-bold text-slate-900 dark:text-slate-100">
                                {assignment.subjectName}
                            </h3>
                            <p className="mt-1 text-sm font-medium text-brand">{assignment.subjectCode}</p>
                            <div className="mt-4">
                                <span className="inline-flex max-w-full items-center rounded-full bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand">
                                    {assignment.gradeName} · {assignment.sectionName}
                                </span>
                            </div>
                            <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                                <span>Open syllabus tracker</span>
                                <ChevronRight size={17} className="text-brand transition group-hover:translate-x-1" />
                            </div>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
