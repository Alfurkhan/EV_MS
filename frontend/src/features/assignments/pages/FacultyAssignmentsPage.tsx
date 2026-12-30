import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import ContextualReportButton from "../../reports/components/ContextualReportButton";
import toast from "react-hot-toast";
import {
    ArrowLeft, BarChart3, BookOpen, BookOpenCheck, ClipboardList, Download,
    Eye, FileUp, PlusCircle, RefreshCw, Save, Send, Trash2, X, FileText,
    ChevronDown, Filter, Search,
} from "lucide-react";
import { getAcademicYears, type AcademicYear } from "../../academic/services/academicYearService";
import { getGradesByAcademicYear, type Grade } from "../../academic/services/gradeService";
import { getSectionsByGrade, type Section } from "../../academic/services/sectionService";
import { getMyTeachingAssignments, type FacultyTeachingAssignment, type Subject } from "../../courses/services/subjectService";
import {
    createAssignmentDraft,
    deleteAssignmentDraft,
    downloadAssignmentAttachment,
    downloadSubmissionAttachment,
    getAssignmentReport,
    getAssignmentSubmissions,
    getFacultyAssignments,
    gradeAssignmentSubmission,
    publishAssignment,
    updateAssignmentDraft,
    uploadAssignmentAttachment,
    getAssignmentAttachmentBlob,
    getSubmissionAttachmentBlob,
} from "../services/assignmentService";
import type { Assignment, AssignmentRequest, AssignmentSubmission } from "../types/assignment";
import type { AssignmentReport } from "../services/assignmentService";


type FacultyView = "subjects" | "subject" | "assignments";
type FormErrors = Partial<Record<keyof AssignmentRequest, string>>;
type ReportStudentFilter = "ALL" | "SUBMITTED" | "PENDING";
type PreviewAttachment = { url: string; name: string; contentType: string; kind: "assignment" | "submission"; id: number };

function resolveAttachmentContentType(blob: Blob, filename: string): string {
    if (blob.type && blob.type !== "application/octet-stream") return blob.type;
    const extension = filename.split(".").pop()?.toLowerCase();
    const knownTypes: Record<string, string> = {
        pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
        gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", txt: "text/plain",
        csv: "text/csv", mp4: "video/mp4", webm: "video/webm", mp3: "audio/mpeg",
        wav: "audio/wav",
    };
    return knownTypes[extension ?? ""] ?? blob.type ?? "application/octet-stream";
}

const blankForm: AssignmentRequest = {
    title: "",
    instructions: "",
    academicYearId: 0,
    gradeId: 0,
    sectionId: 0,
    subjectId: 0,
    dueAt: "",
};

const fieldClass = (invalid?: boolean) =>
    `w-full rounded-lg border px-3 py-2.5 text-sm font-normal outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft ${invalid ? "border-rose-400 bg-rose-50/40" : "border-slate-300"}`;

export default function FacultyAssignmentsPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [view, setView] = useState<FacultyView>("subjects");
    const [assignments, setAssignments] = useState<Assignment[]>([]);
    const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
    const [grades, setGrades] = useState<Grade[]>([]);
    const [sections, setSections] = useState<Section[]>([]);
    const [subjects, setSubjects] = useState<Subject[]>([]);
    const [teachingAssignments, setTeachingAssignments] = useState<FacultyTeachingAssignment[]>([]);
    const [selectedSubjectId, setSelectedSubjectId] = useState<number | null>(null);
    const [form, setForm] = useState<AssignmentRequest>(blankForm);
    const [errors, setErrors] = useState<FormErrors>({});
    const [file, setFile] = useState<File | null>(null);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [selectedAssignment, setSelectedAssignment] = useState<Assignment | null>(null);
    const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
    const [gradeValues, setGradeValues] = useState<Record<number, { marks: string; maxMarks: string; feedback: string }>>({});
    const [report, setReport] = useState<AssignmentReport | null>(null);
    const [reportForId, setReportForId] = useState<number | null>(null);
    const [reportStudentFilter, setReportStudentFilter] = useState<ReportStudentFilter>("ALL");
    const [deleteCandidate, setDeleteCandidate] = useState<Assignment | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [previewAttachment, setPreviewAttachment] = useState<PreviewAttachment | null>(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [loading, setLoading] = useState(true);
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [subjectFiltersOpen, setSubjectFiltersOpen] = useState(false);
    const [subjectSearch, setSubjectSearch] = useState("");
    const [assignmentSearch, setAssignmentSearch] = useState("");
    const [assignmentStatusFilter, setAssignmentStatusFilter] = useState<"ALL" | "DRAFT" | "PUBLISHED">("ALL");
    const [assignmentYearFilter, setAssignmentYearFilter] = useState("");
    const [assignmentSubjectFilter, setAssignmentSubjectFilter] = useState("");
    const [assignmentGradeFilter, setAssignmentGradeFilter] = useState("");
    const [assignmentSectionFilter, setAssignmentSectionFilter] = useState("");
    const [saving, setSaving] = useState(false);
    const [panelLoading, setPanelLoading] = useState(false);
    const [academicDataLoading, setAcademicDataLoading] = useState(true);
    const formRef = useRef<HTMLFormElement>(null);

    const refresh = async () => {
        setLoading(true);
        try {
            setAssignments(await getFacultyAssignments());
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not load assignments.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        void refresh();
        Promise.all([
            getAcademicYears(),
            getMyTeachingAssignments(),
        ])
            .then(([years, assignments]) => {
                setAcademicYears(years.filter((year) => year.active));
                setTeachingAssignments(assignments);
                setSubjects(
                    [...new Map<number, Subject>(assignments.map((entry): [number, Subject] => [
                        entry.subjectId,
                        {
                            id: entry.subjectId,
                            name: entry.subjectName,
                            code: entry.subjectCode,
                            description: null,
                            active: true,
                            assignedFaculties: [],
                        },
                    ])).values()]
                );
            })
            .catch((error: any) =>
                toast.error(
                    error?.response?.data?.message ??
                    "Could not load academic years, subjects, or teaching assignments."
                )
            )
            .finally(() => setAcademicDataLoading(false));
    }, []);

    useEffect(() => () => {
        if (previewAttachment?.url) URL.revokeObjectURL(previewAttachment.url);
    }, [previewAttachment?.url]);

    const selectedSubject = subjects.find((subject) => subject.id === selectedSubjectId) ?? null;
    const subjectAssignments = useMemo(
        () => assignments.filter((assignment) => assignment.subjectId === selectedSubjectId),
        [assignments, selectedSubjectId],
    );

    const subjectTeachingAssignments = teachingAssignments.filter(
        (entry) => entry.subjectId === form.subjectId
    );

    const availableAcademicYears = academicYears.filter((year) =>
        subjectTeachingAssignments.some(
            (entry) => entry.academicYearId === year.id
        )
    );

    const chooseYear = async (value: string) => {
        const id = Number(value);
        setForm((old) => ({ ...old, academicYearId: id, gradeId: 0, sectionId: 0 }));
        setErrors((old) => ({ ...old, academicYearId: undefined, gradeId: undefined, sectionId: undefined }));
        setGrades([]);
        setSections([]);
        if (!id) return;

        try {
            const allowedGradeIds = subjectTeachingAssignments
                .filter((entry) => entry.academicYearId === id)
                .map((entry) => entry.gradeId);

            setGrades(
                (await getGradesByAcademicYear(id)).filter(
                    (grade) => grade.active && allowedGradeIds.includes(grade.id)
                )
            );
        } catch {
            toast.error("Could not load grades for this academic year.");
        }
    };

    const chooseGrade = async (value: string) => {
        const id = Number(value);
        setForm((old) => ({ ...old, gradeId: id, sectionId: 0 }));
        setErrors((old) => ({ ...old, gradeId: undefined, sectionId: undefined }));
        setSections([]);
        if (!id) return;

        try {
            const allowedSectionIds = subjectTeachingAssignments
                .filter(
                    (entry) =>
                        entry.academicYearId === form.academicYearId &&
                        entry.gradeId === id
                )
                .map((entry) => entry.sectionId);

            setSections(
                (await getSectionsByGrade(id)).filter(
                    (section) => section.active && allowedSectionIds.includes(section.id)
                )
            );
        } catch {
            toast.error("Could not load sections for this grade.");
        }
    };

    const resetForm = () => {
        setForm({ ...blankForm, subjectId: selectedSubjectId ?? 0 });
        setFile(null);
        setEditingId(null);
        setErrors({});
        setGrades([]);
        setSections([]);
        setShowForm(false);
    };

    const openCreate = () => {
        setEditingId(null);
        setForm({ ...blankForm, subjectId: selectedSubjectId ?? 0 });
        setErrors({});
        setFile(null);
        setGrades([]);
        setSections([]);
        setShowForm(true);
    };

    useEffect(() => {
        if (searchParams.get("action") !== "create" || academicDataLoading) return;
        const firstAssignedSubject = subjects.find((subject) =>
            teachingAssignments.some((entry) => entry.subjectId === subject.id)
        );
        if (!firstAssignedSubject) {
            toast.error("No approved teaching assignment is available for creating an assignment.");
        } else {
            setSelectedSubjectId(firstAssignedSubject.id);
            setView("subject");
            setEditingId(null);
            setForm({ ...blankForm, subjectId: firstAssignedSubject.id });
            setErrors({});
            setFile(null);
            setGrades([]);
            setSections([]);
            setShowForm(true);
        }
        setSearchParams({}, { replace: true });
    }, [searchParams, academicDataLoading, subjects, teachingAssignments, setSearchParams]);

    const save = async (publishAfterSave: boolean) => {
        const nextErrors: FormErrors = {};
        if (!form.title.trim()) nextErrors.title = "Enter an assignment title.";
        if (!form.instructions.trim()) nextErrors.instructions = "Add instructions so students know what to do.";
        if (!form.academicYearId) nextErrors.academicYearId = "Select an academic year.";
        if (!form.gradeId) nextErrors.gradeId = "Select a grade.";
        if (!form.sectionId) nextErrors.sectionId = "Select a section.";
        if (!form.subjectId) nextErrors.subjectId = "Select an assigned subject.";
        if (!form.dueAt || Number.isNaN(new Date(form.dueAt).getTime())) nextErrors.dueAt = "Choose a valid due date and time.";
        if (file && file.size > 25 * 1024 * 1024) {
            toast.error("The assignment attachment must be 25 MB or smaller.");
            return;
        }
        setErrors(nextErrors);
        if (Object.keys(nextErrors).length) {
            toast.error("Please correct the highlighted fields before continuing.");
            formRef.current?.reportValidity();
            return;
        }

        setSaving(true);
        try {
            let saved: Assignment;
            if (editingId === null) saved = await createAssignmentDraft(form);
            else saved = await updateAssignmentDraft(editingId, form);
            if (file) saved = await uploadAssignmentAttachment(saved.id, file);
            if (publishAfterSave && saved.status === "DRAFT") {
                await publishAssignment(saved.id);
                toast.success("Assignment published successfully. Students in the selected class can now see it.");
            } else {
                toast.success(editingId === null ? "Assignment draft saved successfully." : "Assignment draft updated successfully.");
            }
            resetForm();
            await refresh();
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not save the assignment. Check the selected class and your approved timetable.");
        } finally {
            setSaving(false);
        }
    };

    const edit = async (assignment: Assignment) => {
        if (assignment.status !== "DRAFT") {
            toast.error("Only draft assignments can be edited.");
            return;
        }
        setSelectedSubjectId(assignment.subjectId);
        setView("subject");
        setEditingId(assignment.id);
        setSelectedAssignment(null);
        setForm({
            title: assignment.title,
            instructions: assignment.instructions,
            academicYearId: assignment.academicYearId,
            gradeId: assignment.gradeId,
            sectionId: assignment.sectionId,
            subjectId: assignment.subjectId,
            dueAt: assignment.dueAt.slice(0, 16),
        });
        setErrors({});
        setFile(null);
        setShowForm(true);
        try {
            const allowedEntries = teachingAssignments.filter(
                (entry) =>
                    entry.subjectId === assignment.subjectId &&
                    entry.academicYearId === assignment.academicYearId
            );

            const allowedGradeIds = allowedEntries.map((entry) => entry.gradeId);
            const allowedSectionIds = allowedEntries
                .filter((entry) => entry.gradeId === assignment.gradeId)
                .map((entry) => entry.sectionId);

            const [gradeList, sectionList] = await Promise.all([
                getGradesByAcademicYear(assignment.academicYearId),
                getSectionsByGrade(assignment.gradeId),
            ]);

            setGrades(
                gradeList.filter(
                    (grade) => grade.active && allowedGradeIds.includes(grade.id)
                )
            );

            setSections(
                sectionList.filter(
                    (section) => section.active && allowedSectionIds.includes(section.id)
                )
            );
        } catch {
            toast.error("Assignment details loaded, but grade or section options could not be refreshed.");
        }
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    const publish = async (assignment: Assignment) => {
        try {
            await publishAssignment(assignment.id);
            toast.success("Assignment published to enrolled students.");
            await refresh();
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not publish this assignment.");
        }
    };

    const remove = (assignment: Assignment) => setDeleteCandidate(assignment);

    const confirmRemove = async () => {
        if (!deleteCandidate) return;
        const assignment = deleteCandidate;
        setDeleting(true);
        try {
            await deleteAssignmentDraft(assignment.id);
            toast.success("Assignment deleted successfully.");
            if (selectedAssignment?.id === assignment.id) setSelectedAssignment(null);
            if (reportForId === assignment.id) { setReportForId(null); setReport(null); }
            setDeleteCandidate(null);
            await refresh();
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not delete this assignment.");
        } finally {
            setDeleting(false);
        }
    };

    const openAttachmentPreview = async (kind: "assignment" | "submission", id: number, filename: string) => {
        setPreviewAttachment(null);
        setPreviewLoading(true);
        try {
            const blob = kind === "assignment"
                ? await getAssignmentAttachmentBlob(id)
                : await getSubmissionAttachmentBlob(id);
            const contentType = resolveAttachmentContentType(blob, filename);
            const previewBlob = new Blob([blob], { type: contentType });
            setPreviewAttachment({ url: URL.createObjectURL(previewBlob), name: filename, contentType, kind, id });
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? error?.message ?? "Could not load the attachment preview.");
        } finally {
            setPreviewLoading(false);
        }
    };

    const openSubmissions = async (assignment: Assignment) => {
        setSelectedAssignment(assignment);
        setReportForId(null);
        setReport(null);
        setPanelLoading(true);
        setSubmissions([]);
        try {
            const rows = await getAssignmentSubmissions(assignment.id);
            setSubmissions(rows);
            setGradeValues(Object.fromEntries(rows.map((row) => [row.id, {
                marks: row.marks == null ? "" : String(row.marks),
                maxMarks: row.maxMarks == null ? "100" : String(row.maxMarks),
                feedback: row.feedback ?? "",
            }])));
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not load submissions.");
            setSelectedAssignment(null);
        } finally {
            setPanelLoading(false);
        }
    };

    const openReport = async (assignment: Assignment) => {
        setSelectedAssignment(null);
        setReportForId(assignment.id);
        setReportStudentFilter("ALL");
        setReport(null);
        setPanelLoading(true);
        try {
            setReport(await getAssignmentReport(assignment.id));
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not load the submission report.");
            setReportForId(null);
        } finally {
            setPanelLoading(false);
        }
    };

    const saveGrade = async (submission: AssignmentSubmission) => {
        const value = gradeValues[submission.id];
        const marks = Number(value?.marks);
        const maxMarks = Number(value?.maxMarks);
        if (value?.marks === "" || !Number.isFinite(marks) || !Number.isFinite(maxMarks) || marks < 0 || maxMarks <= 0 || marks > maxMarks) {
            toast.error("Enter valid marks, with marks between zero and the maximum.");
            return;
        }
        try {
            await gradeAssignmentSubmission(submission.id, { marks, maxMarks, feedback: value.feedback });
            toast.success("Grade and feedback saved.");
            if (selectedAssignment) await openSubmissions(selectedAssignment);
            await refresh();
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not save the grade.");
        }
    };

    const filteredAssignments = useMemo(() => {
        const query = assignmentSearch.trim().toLowerCase();
        return assignments.filter((assignment) => {
            const matchesSearch = !query || [
                assignment.title,
                assignment.instructions,
                assignment.subjectName,
                assignment.subjectCode,
                assignment.academicYearName,
                assignment.gradeName,
                assignment.sectionName,
            ].some((value) => (value ?? "").toLowerCase().includes(query));
            return matchesSearch
                && (assignmentStatusFilter === "ALL" || assignment.status === assignmentStatusFilter)
                && (!assignmentYearFilter || String(assignment.academicYearId) === assignmentYearFilter)
                && (!assignmentSubjectFilter || String(assignment.subjectId) === assignmentSubjectFilter)
                && (!assignmentGradeFilter || String(assignment.gradeId) === assignmentGradeFilter)
                && (!assignmentSectionFilter || String(assignment.sectionId) === assignmentSectionFilter);
        });
    }, [assignments, assignmentSearch, assignmentStatusFilter, assignmentYearFilter, assignmentSubjectFilter, assignmentGradeFilter, assignmentSectionFilter]);

    const filteredSubjectAssignments = useMemo(
        () => filteredAssignments.filter((assignment) => assignment.subjectId === selectedSubjectId),
        [filteredAssignments, selectedSubjectId],
    );

    const filteredSubjects = useMemo(() => {
        const query = subjectSearch.trim().toLowerCase();
        return subjects.filter((subject) =>
            !query || [subject.name, subject.code].some((value) => (value ?? "").toLowerCase().includes(query))
        );
    }, [subjects, subjectSearch]);

    const activeSubjectFilterCount = subjectSearch.trim() ? 1 : 0;

    const activeFilterCount = [
        assignmentSearch.trim(),
        assignmentStatusFilter !== "ALL" ? assignmentStatusFilter : "",
        assignmentYearFilter,
        assignmentSubjectFilter,
        assignmentGradeFilter,
        assignmentSectionFilter,
    ].filter(Boolean).length;

    const clearAssignmentFilters = () => {
        setAssignmentSearch("");
        setAssignmentStatusFilter("ALL");
        setAssignmentYearFilter("");
        setAssignmentSubjectFilter("");
        setAssignmentGradeFilter("");
        setAssignmentSectionFilter("");
    };

    const yearFilterOptions = [...new Map(assignments.map((item) => [item.academicYearId, item.academicYearName])).entries()]
        .sort((a, b) => a[1].localeCompare(b[1]));
    const subjectFilterOptions = [...new Map(assignments.map((item) => [item.subjectId, item.subjectName])).entries()]
        .sort((a, b) => a[1].localeCompare(b[1]));
    const gradeFilterOptions = [...new Map(assignments.map((item) => [item.gradeId, item.gradeName])).entries()]
        .sort((a, b) => a[1].localeCompare(b[1]));
    const sectionFilterOptions = [...new Map(assignments.map((item) => [item.sectionId, item.sectionName])).entries()]
        .sort((a, b) => a[1].localeCompare(b[1]));

    const renderAssignment = (assignment: Assignment) => (
        <article key={assignment.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><h3 className="text-lg font-semibold text-slate-800">{assignment.title}</h3><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${assignment.status === "PUBLISHED" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{assignment.status}</span></div>
                    <p className="mt-1 text-sm text-slate-600">Grade {assignment.gradeName}, Section {assignment.sectionName} · {assignment.academicYearName}</p>
                    <p className="mt-1 text-sm text-slate-500">Due {new Date(assignment.dueAt).toLocaleString()} · {assignment.submissionCount} submission(s)</p>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{assignment.instructions}</p>
                    {assignment.hasAttachment && <div className="mt-3 flex flex-wrap gap-4"><button type="button" onClick={() => void openAttachmentPreview("assignment", assignment.id, assignment.attachmentName ?? "assignment-attachment")} className="inline-flex items-center gap-2 text-sm font-semibold text-brand"><Eye size={15} /> View attachment</button><button type="button" onClick={() => void downloadAssignmentAttachment(assignment.id, assignment.attachmentName ?? "assignment-attachment").catch(() => toast.error("Could not download attachment."))} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600"><Download size={15} /> Download</button></div>}
                </div>
                <div className="flex flex-wrap gap-2 lg:max-w-xs lg:justify-end">
                    {assignment.status === "DRAFT" && <><button type="button" onClick={() => void edit(assignment)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Edit</button><button type="button" onClick={() => void publish(assignment)} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700"><Send size={14} /> Publish</button></>}
                    {assignment.status === "PUBLISHED" && <><button type="button" onClick={() => void openSubmissions(assignment)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-white hover:bg-brand-hover"><BookOpenCheck size={15} /> Review submissions</button><button type="button" onClick={() => void openReport(assignment)} className="inline-flex items-center gap-1.5 rounded-lg border border-brand/20 px-3 py-2 text-sm font-semibold text-brand hover:bg-brand-soft"><BarChart3 size={15} /> Report</button></>}
                    <button type="button" onClick={() => remove(assignment)} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-50"><Trash2 size={14} /> Delete</button>
                </div>
            </div>
        </article>
    );

    return (
        <div className="mx-auto max-w-7xl space-y-6">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <div><h1 className="text-3xl font-bold text-slate-800">Assignments</h1><p className="mt-1 text-sm text-slate-500">Create work by subject, publish it to your classes, and track student progress.</p></div>
                <button type="button" onClick={() => void refresh()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"><RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh</button>
            </header>

            <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
                <button type="button" onClick={() => { setView("subjects"); setSelectedSubjectId(null); setShowForm(false); setSelectedAssignment(null); setReportForId(null); }} className={`rounded-lg px-4 py-2.5 text-sm font-semibold ${view !== "assignments" ? "bg-brand text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>My Subjects</button>
                <button type="button" onClick={() => { setView("assignments"); setShowForm(false); setSelectedAssignment(null); setReportForId(null); }} className={`rounded-lg px-4 py-2.5 text-sm font-semibold ${view === "assignments" ? "bg-brand text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>Your Assignments</button>
            </div>

            {view === "subjects" && <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div><h2 className="text-xl font-semibold text-slate-800">My Subjects</h2><p className="mt-1 text-sm text-slate-500">Choose a subject to create assignments and review its existing work.</p></div>
                    {subjects.length > 0 && <button type="button" onClick={() => setSubjectFiltersOpen((open) => !open)} aria-expanded={subjectFiltersOpen} aria-controls="faculty-subject-filters" className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold transition ${subjectFiltersOpen || activeSubjectFilterCount > 0 ? "border-brand/20 bg-brand-soft text-brand" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>
                        <Filter size={16} /> Filters
                        {activeSubjectFilterCount > 0 && <span className="rounded-full bg-brand px-2 py-0.5 text-xs text-white">{activeSubjectFilterCount}</span>}
                        <ChevronDown size={16} className={`transition-transform ${subjectFiltersOpen ? "rotate-180" : ""}`} />
                    </button>}
                </div>
                {subjectFiltersOpen && subjects.length > 0 && <div id="faculty-subject-filters" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold text-slate-800">Filter subjects</h3><p className="text-xs text-slate-500">Search by subject name or subject code.</p></div><button type="button" onClick={() => setSubjectSearch("")} disabled={!subjectSearch.trim()} className="text-sm font-semibold text-brand hover:text-brand disabled:cursor-not-allowed disabled:text-slate-400">Clear filters</button></div>
                    <label className="block text-xs font-semibold text-slate-600">Search subjects
                        <span className="relative mt-1 block"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={subjectSearch} onChange={(event) => setSubjectSearch(event.target.value)} placeholder="Search subject name or code…" className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm font-normal outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft" /></span>
                    </label>
                </div>}
                {loading ? <div className="rounded-2xl bg-white p-10 text-center text-sm text-slate-500">Loading your subjects…</div>
                    : subjects.length === 0 ? <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center"><BookOpen className="mx-auto text-slate-300" size={34} /><h3 className="mt-3 font-semibold text-slate-800">No assigned subjects found</h3><p className="mt-1 text-sm text-slate-500">Subjects assigned to you through the school timetable will appear here.</p></div>
                    : <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{filteredSubjects.map((subject) => {
                        const count = assignments.filter((assignment) => assignment.subjectId === subject.id).length;
                        return <button key={subject.id} type="button" onClick={() => { setSelectedSubjectId(subject.id); setView("subject"); setShowForm(false); setSelectedAssignment(null); setReportForId(null); }} className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-brand/20 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-brand/20">
                            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft text-brand"><BookOpen size={22} /></span><h3 className="mt-4 text-lg font-semibold text-slate-800">{subject.name}</h3><p className="mt-1 text-xs font-semibold uppercase tracking-wide text-brand">{subject.code}</p><p className="mt-3 text-sm text-slate-500">{count} {count === 1 ? "assignment" : "assignments"} created</p><p className="mt-4 border-t border-slate-100 pt-3 text-sm font-semibold text-brand">Open subject →</p>
                        </button>;
                    })}</div>}
                {!loading && subjects.length > 0 && filteredSubjects.length === 0 && <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center"><Search className="mx-auto text-slate-300" size={32} /><h3 className="mt-3 font-semibold text-slate-800">No matching subjects</h3><p className="mt-1 text-sm text-slate-500">Try another subject name or code.</p><button type="button" onClick={() => setSubjectSearch("")} className="mt-4 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Clear filters</button></div>}
            </>}

            {view === "subject" && selectedSubject && <>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/10 bg-brand-soft/60 p-5">
                    <div><button type="button" onClick={() => { setView("subjects"); setSelectedSubjectId(null); setShowForm(false); }} className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-brand"><ArrowLeft size={15} /> All subjects</button><p className="text-xs font-semibold uppercase tracking-wide text-brand">{selectedSubject.code}</p><h2 className="mt-1 text-2xl font-bold text-slate-800">{selectedSubject.name}</h2><p className="mt-1 text-sm text-slate-600">Manage assignments for this subject.</p></div>
                    {!showForm && <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover"><PlusCircle size={16} /> Create assignment</button>}
                </div>

                {showForm && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) resetForm(); }}><section role="dialog" aria-modal="true" aria-labelledby="assignment-form-title" className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
                    <div className="mb-4 flex items-center justify-between gap-3"><h3 id="assignment-form-title" className="flex items-center gap-2 text-lg font-semibold text-slate-800"><Save size={18} /> {editingId ? "Edit assignment draft" : "Create assignment"}</h3><button type="button" onClick={resetForm} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close assignment form"><X size={18} /></button></div>
                    <form ref={formRef} onSubmit={(event) => event.preventDefault()} className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <label className="space-y-1 text-sm font-medium text-slate-700">Assignment title
                            <input required maxLength={200} aria-invalid={Boolean(errors.title)} className={fieldClass(Boolean(errors.title))} value={form.title} onChange={(event) => { setForm({ ...form, title: event.target.value }); setErrors((old) => ({ ...old, title: undefined })); }} placeholder="e.g. Chapter 4 exercises" />
                            {errors.title && <span className="block text-xs font-medium text-rose-600">{errors.title}</span>}
                        </label>
                        <label className="space-y-1 text-sm font-medium text-slate-700">Due date and time
                            <input required type="datetime-local" aria-invalid={Boolean(errors.dueAt)} className={fieldClass(Boolean(errors.dueAt))} value={form.dueAt} onChange={(event) => { setForm({ ...form, dueAt: event.target.value }); setErrors((old) => ({ ...old, dueAt: undefined })); }} />
                            {errors.dueAt && <span className="block text-xs font-medium text-rose-600">{errors.dueAt}</span>}
                            <span className="block text-xs font-normal text-slate-500">Students can update a submission until this deadline.</span>
                        </label>
                        <label className="space-y-1 text-sm font-medium text-slate-700">Academic year
                            <select required aria-invalid={Boolean(errors.academicYearId)}
                                    className={fieldClass(Boolean(errors.academicYearId))}
                                    value={form.academicYearId || ""}
                                    onChange={(event) => void chooseYear(event.target.value)}>
                                <option value="">Select academic year</option>
                                {availableAcademicYears.map((year) => (
                                    <option key={year.id} value={year.id}>{year.name}</option>
                                ))}
                            </select>
                            {errors.academicYearId && <span className="block text-xs font-medium text-rose-600">{errors.academicYearId}</span>}
                        </label>
                        <label className="space-y-1 text-sm font-medium text-slate-700">Grade
                            <select required disabled={!form.academicYearId} aria-invalid={Boolean(errors.gradeId)} className={fieldClass(Boolean(errors.gradeId)) + " disabled:bg-slate-100"} value={form.gradeId || ""} onChange={(event) => void chooseGrade(event.target.value)}><option value="">Select grade</option>{grades.map((grade) => <option key={grade.id} value={grade.id}>{grade.name}</option>)}</select>
                            {errors.gradeId && <span className="block text-xs font-medium text-rose-600">{errors.gradeId}</span>}
                        </label>
                        <label className="space-y-1 text-sm font-medium text-slate-700">Section
                            <select required disabled={!form.gradeId} aria-invalid={Boolean(errors.sectionId)} className={fieldClass(Boolean(errors.sectionId)) + " disabled:bg-slate-100"} value={form.sectionId || ""} onChange={(event) => { setForm({ ...form, sectionId: Number(event.target.value) }); setErrors((old) => ({ ...old, sectionId: undefined })); }}><option value="">Select section</option>{sections.map((section) => <option key={section.id} value={section.id}>{section.name}</option>)}</select>
                            {errors.sectionId && <span className="block text-xs font-medium text-rose-600">{errors.sectionId}</span>}
                        </label>
                        <label className="space-y-1 text-sm font-medium text-slate-700">Assigned subject
                            <select required disabled={editingId !== null} aria-invalid={Boolean(errors.subjectId)} className={fieldClass(Boolean(errors.subjectId)) + " disabled:bg-slate-100"} value={form.subjectId || ""} onChange={(event) => { const subjectId = Number(event.target.value); setSelectedSubjectId(subjectId); setForm((old) => ({ ...old, subjectId, academicYearId: 0, gradeId: 0, sectionId: 0 })); setGrades([]); setSections([]); setErrors((old) => ({ ...old, subjectId: undefined, academicYearId: undefined, gradeId: undefined, sectionId: undefined })); }}><option value="">Select subject</option>{subjects.filter((subject) => teachingAssignments.some((entry) => entry.subjectId === subject.id)).map((subject) => <option key={subject.id} value={subject.id}>{subject.name} ({subject.code})</option>)}</select>
                            <span className="block text-xs font-normal text-slate-500">{editingId !== null ? "Subject cannot be changed while editing an existing assignment." : "Choose any subject assigned to you in an approved timetable."}</span>
                            {errors.subjectId && <span className="block text-xs font-medium text-rose-600">{errors.subjectId}</span>}
                        </label>
                        <label className="space-y-1 text-sm font-medium text-slate-700 md:col-span-2">Instructions
                            <textarea required maxLength={20000} rows={4} aria-invalid={Boolean(errors.instructions)} className={fieldClass(Boolean(errors.instructions))} value={form.instructions} onChange={(event) => { setForm({ ...form, instructions: event.target.value }); setErrors((old) => ({ ...old, instructions: undefined })); }} placeholder="Explain the task, expected format, and submission requirements." />
                            {errors.instructions && <span className="block text-xs font-medium text-rose-600">{errors.instructions}</span>}
                        </label>
                        <label className="space-y-1 text-sm font-medium text-slate-700 md:col-span-2">Attachment (optional, maximum 25 MB)
                            <input type="file" className="block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5" onChange={(event) => { const picked = event.target.files?.[0] ?? null; if (picked && picked.size > 25 * 1024 * 1024) { setFile(null); toast.error("Choose a file no larger than 25 MB."); event.target.value = ""; return; } setFile(picked); }} />
                            <span className="block text-xs font-normal text-slate-500">Optional. Add a worksheet, PDF, or other instructions for your students.</span>
                        </label>
                    </form>
                    <div className="mt-4 flex flex-wrap gap-2">
                        <button disabled={saving} type="button" onClick={() => void save(false)} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"><Save size={16} /> {saving ? "Saving…" : editingId ? "Update draft" : "Save draft"}</button>
                        <button disabled={saving} type="button" onClick={() => void save(true)} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"><Send size={16} /> {saving ? "Saving…" : "Publish assignment"}</button>
                        <button type="button" onClick={resetForm} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">Cancel</button>
                    </div>
                    <p className="mt-3 text-xs text-slate-500">Only classes assigned to you in an approved timetable can be selected. Publishing makes this assignment visible to students actively enrolled in the selected class.</p>
                </section></div>}

                {!showForm && subjectAssignments.length > 0 && <section className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-lg font-semibold text-slate-800">Assignments for {selectedSubject.name}</h3><p className="text-xs text-slate-500">Showing assignments for this subject.</p></div><button type="button" onClick={() => setFiltersOpen((open) => !open)} aria-expanded={filtersOpen} aria-controls="faculty-assignment-filters" className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold transition ${filtersOpen || activeFilterCount > 0 ? "border-brand/20 bg-brand-soft text-brand" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}><Filter size={16} /> Filters{activeFilterCount > 0 && <span className="rounded-full bg-brand px-2 py-0.5 text-xs text-white">{activeFilterCount}</span>}<ChevronDown size={16} className={`transition-transform ${filtersOpen ? "rotate-180" : ""}`} /></button></div>
                    {filtersOpen && <div id="faculty-assignment-filters" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold text-slate-800">Filter assignments</h3><p className="text-xs text-slate-500">Narrow this subject’s assignments by keyword, status, or class details.</p></div><button type="button" onClick={clearAssignmentFilters} disabled={activeFilterCount === 0} className="text-sm font-semibold text-brand hover:text-brand disabled:cursor-not-allowed disabled:text-slate-400">Clear filters</button></div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            <label className="text-xs font-semibold text-slate-600 sm:col-span-2 lg:col-span-3">Search assignments<span className="relative mt-1 block"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={assignmentSearch} onChange={(event) => setAssignmentSearch(event.target.value)} placeholder="Search title, instructions, subject, or class…" className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm font-normal outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft" /></span></label>
                            <label className="text-xs font-semibold text-slate-600">Status<select value={assignmentStatusFilter} onChange={(event) => setAssignmentStatusFilter(event.target.value as "ALL" | "DRAFT" | "PUBLISHED")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft"><option value="ALL">All statuses</option><option value="DRAFT">Draft</option><option value="PUBLISHED">Published</option></select></label>
                            <label className="text-xs font-semibold text-slate-600">Academic year<select value={assignmentYearFilter} onChange={(event) => setAssignmentYearFilter(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft"><option value="">All academic years</option>{yearFilterOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
                            <label className="text-xs font-semibold text-slate-600">Subject<select value={assignmentSubjectFilter} onChange={(event) => setAssignmentSubjectFilter(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft"><option value="">All subjects</option>{subjectFilterOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
                            <label className="text-xs font-semibold text-slate-600">Grade<select value={assignmentGradeFilter} onChange={(event) => setAssignmentGradeFilter(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft"><option value="">All grades</option>{gradeFilterOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
                            <label className="text-xs font-semibold text-slate-600">Section<select value={assignmentSectionFilter} onChange={(event) => setAssignmentSectionFilter(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft"><option value="">All sections</option>{sectionFilterOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
                        </div>
                    </div>}
                    {filteredSubjectAssignments.length === 0 ? <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center"><Search className="mx-auto text-slate-300" size={32} /><h3 className="mt-3 font-semibold text-slate-800">No matching assignments</h3><p className="mt-1 text-sm text-slate-500">Try adjusting your filters or search terms.</p><button type="button" onClick={clearAssignmentFilters} className="mt-4 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Clear filters</button></div> : <div className="space-y-3">{filteredSubjectAssignments.map(renderAssignment)}</div>}
                </section>}
                {!loading && subjectAssignments.length === 0 && !showForm ? <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center"><ClipboardList className="mx-auto text-slate-300" size={36} /><h3 className="mt-3 font-semibold text-slate-800">No assignments have been created yet</h3><p className="mt-1 text-sm text-slate-500">Create the first assignment for {selectedSubject.name} when you’re ready.</p><button type="button" onClick={openCreate} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover"><PlusCircle size={16} /> Create assignment</button></div>
                    : loading ? <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500">Loading assignments…</div>
                    : !showForm && <section className="space-y-3"><h3 className="text-lg font-semibold text-slate-800">Assignments for {selectedSubject.name}</h3>{subjectAssignments.map(renderAssignment)}</section>}
            </>}

            {view === "assignments" && <section className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div><h2 className="text-xl font-semibold text-slate-800">Your Assignments</h2><p className="mt-1 text-sm text-slate-500">Manage drafts, publish work, review submissions, and monitor class progress.</p></div>
                    {assignments.length > 0 && <button
                        type="button"
                        onClick={() => setFiltersOpen((open) => !open)}
                        aria-expanded={filtersOpen}
                        aria-controls="faculty-assignment-filters"
                        className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold transition ${filtersOpen || activeFilterCount > 0 ? "border-brand/20 bg-brand-soft text-brand" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}
                    >
                        <Filter size={16} /> Filters
                        {activeFilterCount > 0 && <span className="rounded-full bg-brand px-2 py-0.5 text-xs text-white">{activeFilterCount}</span>}
                        <ChevronDown size={16} className={`transition-transform ${filtersOpen ? "rotate-180" : ""}`} />
                    </button>}
                </div>
                {filtersOpen && assignments.length > 0 && <div id="faculty-assignment-filters" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                        <div><h3 className="font-semibold text-slate-800">Filter assignments</h3><p className="text-xs text-slate-500">Narrow your list by keyword, status, or class details.</p></div>
                        <button type="button" onClick={clearAssignmentFilters} disabled={activeFilterCount === 0} className="text-sm font-semibold text-brand hover:text-brand disabled:cursor-not-allowed disabled:text-slate-400">Clear filters</button>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <label className="text-xs font-semibold text-slate-600 sm:col-span-2 lg:col-span-3">Search assignments
                            <span className="relative mt-1 block">
                                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input value={assignmentSearch} onChange={(event) => setAssignmentSearch(event.target.value)} placeholder="Search title, instructions, subject, or class…" className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm font-normal outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft" />
                            </span>
                        </label>
                        <label className="text-xs font-semibold text-slate-600">Status
                            <select value={assignmentStatusFilter} onChange={(event) => setAssignmentStatusFilter(event.target.value as "ALL" | "DRAFT" | "PUBLISHED")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft">
                                <option value="ALL">All statuses</option><option value="DRAFT">Draft</option><option value="PUBLISHED">Published</option>
                            </select>
                        </label>
                        <label className="text-xs font-semibold text-slate-600">Academic year
                            <select value={assignmentYearFilter} onChange={(event) => setAssignmentYearFilter(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft">
                                <option value="">All academic years</option>{yearFilterOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                            </select>
                        </label>
                        <label className="text-xs font-semibold text-slate-600">Subject
                            <select value={assignmentSubjectFilter} onChange={(event) => setAssignmentSubjectFilter(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft">
                                <option value="">All subjects</option>{subjectFilterOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                            </select>
                        </label>
                        <label className="text-xs font-semibold text-slate-600">Grade
                            <select value={assignmentGradeFilter} onChange={(event) => setAssignmentGradeFilter(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft">
                                <option value="">All grades</option>{gradeFilterOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                            </select>
                        </label>
                        <label className="text-xs font-semibold text-slate-600">Section
                            <select value={assignmentSectionFilter} onChange={(event) => setAssignmentSectionFilter(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft">
                                <option value="">All sections</option>{sectionFilterOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                            </select>
                        </label>
                    </div>
                </div>}
                {loading ? <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500">Loading assignments…</div>
                    : assignments.length === 0 ? <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center"><ClipboardList className="mx-auto text-slate-300" size={36} /><h3 className="mt-3 font-semibold text-slate-800">No assignments have been created yet</h3><p className="mt-1 text-sm text-slate-500">Open My Subjects to create your first assignment.</p><button type="button" onClick={() => setView("subjects")} className="mt-4 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white">Browse my subjects</button></div>
                    : filteredAssignments.length === 0 ? <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center"><Search className="mx-auto text-slate-300" size={32} /><h3 className="mt-3 font-semibold text-slate-800">No matching assignments</h3><p className="mt-1 text-sm text-slate-500">Try adjusting your filters or search terms.</p><button type="button" onClick={clearAssignmentFilters} className="mt-4 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Clear filters</button></div>
                    : <><p className="text-xs text-slate-500">Showing {filteredAssignments.length} of {assignments.length} assignments</p><div className="space-y-3">{filteredAssignments.map(renderAssignment)}</div></>}
            </section>}

            {reportForId !== null && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { setReportForId(null); setReport(null); } }}><section role="dialog" aria-modal="true" aria-labelledby="assignment-report-title" className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
                <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 id="assignment-report-title" className="flex items-center gap-2 text-xl font-semibold text-slate-800"><BarChart3 size={20} /> Submission report</h2><p className="mt-1 text-sm text-slate-500">{assignments.find((item) => item.id === reportForId)?.title ?? "Assignment progress"}</p></div><button type="button" onClick={() => { setReportForId(null); setReport(null); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700">Close</button></div>
                {panelLoading ? <p className="mt-4 rounded-xl bg-white p-6 text-sm text-slate-500">Calculating class progress…</p>
                    : report && <><div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <button type="button" onClick={() => setReportStudentFilter("ALL")} aria-pressed={reportStudentFilter === "ALL"} className={`rounded-xl border bg-white p-4 text-left transition hover:border-brand hover:shadow-sm ${reportStudentFilter === "ALL" ? "border-brand ring-2 ring-brand/20" : "border-transparent"}`}><p className="text-xs text-slate-500">Students in class</p><p className="mt-1 text-2xl font-bold text-slate-800">{report.totalStudents}</p><p className="mt-1 text-xs font-medium text-brand">View all students →</p></button>
                    <button type="button" onClick={() => setReportStudentFilter("SUBMITTED")} aria-pressed={reportStudentFilter === "SUBMITTED"} className={`rounded-xl border bg-white p-4 text-left transition hover:border-emerald-300 hover:shadow-sm ${reportStudentFilter === "SUBMITTED" ? "border-emerald-400 ring-2 ring-emerald-100" : "border-transparent"}`}><p className="text-xs text-slate-500">Submitted</p><p className="mt-1 text-2xl font-bold text-emerald-700">{report.submittedCount}</p><p className="mt-1 text-xs font-medium text-emerald-700">View submitters →</p></button>
                    <button type="button" onClick={() => setReportStudentFilter("PENDING")} aria-pressed={reportStudentFilter === "PENDING"} className={`rounded-xl border bg-white p-4 text-left transition hover:border-amber-300 hover:shadow-sm ${reportStudentFilter === "PENDING" ? "border-amber-400 ring-2 ring-amber-100" : "border-transparent"}`}><p className="text-xs text-slate-500">Pending</p><p className="mt-1 text-2xl font-bold text-amber-700">{report.pendingCount}</p><p className="mt-1 text-xs font-medium text-amber-700">View pending students →</p></button>
                </div><div className="mt-4 rounded-xl bg-white p-4"><div className="mb-2 flex items-center justify-between text-sm"><span className="font-semibold text-slate-700">Submission rate</span><span className="font-bold text-brand">{report.submissionRate}%</span></div><div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand transition-all" style={{ width: `${Math.min(100, report.submissionRate)}%` }} /></div><p className="mt-2 text-xs text-slate-500">Counts are based on active student enrollments in this assignment’s academic year, grade, and section.</p></div>
                <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white"><div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3"><h3 className="font-semibold text-slate-800">{reportStudentFilter === "ALL" ? "All enrolled students" : reportStudentFilter === "SUBMITTED" ? "Students who submitted" : "Students pending submission"}</h3><span className="text-xs text-slate-500">{report.students.filter((student) => reportStudentFilter === "ALL" || student.submitted === (reportStudentFilter === "SUBMITTED")).length} student(s)</span></div>
                    {report.students.filter((student) => reportStudentFilter === "ALL" || student.submitted === (reportStudentFilter === "SUBMITTED")).length === 0 ? <p className="p-6 text-center text-sm text-slate-500">No students match this status.</p> : <div className="max-h-72 overflow-y-auto"><table className="w-full text-left text-sm"><thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Submitted at</th></tr></thead><tbody>{report.students.filter((student) => reportStudentFilter === "ALL" || student.submitted === (reportStudentFilter === "SUBMITTED")).map((student) => <tr key={student.studentId} className="border-t border-slate-100"><td className="px-4 py-3 font-medium text-slate-800">{student.studentName || "Unnamed student"}</td><td className="px-4 py-3 text-slate-600">{student.studentEmail || "—"}</td><td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs font-semibold ${student.submitted ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{student.submitted ? student.graded ? "Submitted · Graded" : "Submitted" : "Pending"}</span></td><td className="px-4 py-3 text-slate-600">{student.submittedAt ? new Date(student.submittedAt).toLocaleString() : "—"}</td></tr>)}</tbody></table></div>}</div></>}
            </section></div>}

            {selectedAssignment && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedAssignment(null); }}><section role="dialog" aria-modal="true" aria-labelledby="review-submissions-title" className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
                <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 id="review-submissions-title" className="text-xl font-semibold text-slate-800">Review submissions: {selectedAssignment.title}</h2><p className="text-sm text-slate-500">Review the student work, assign marks, and provide feedback.</p></div><button type="button" onClick={() => setSelectedAssignment(null)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700">Close</button></div>
                <div className="mt-4 max-h-[70vh] space-y-3 overflow-y-auto pr-1">
                    {panelLoading ? <p className="rounded-xl bg-white p-6 text-sm text-slate-500">Loading submissions…</p>
                        : submissions.length === 0 ? <p className="rounded-xl bg-white p-6 text-center text-sm text-slate-500">No student submissions yet. The review panel will list each submission when students turn in their work.</p>
                        : submissions.map((submission) => {
                            const value = gradeValues[submission.id] ?? { marks: "", maxMarks: "100", feedback: "" };
                            return <article key={submission.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                                <div className="flex flex-wrap justify-between gap-2"><div><h3 className="font-semibold text-slate-800">{submission.studentName}</h3><p className="text-xs text-slate-500">{submission.studentEmail} · Submitted {submission.submittedAt ? new Date(submission.submittedAt).toLocaleString() : "—"}</p></div><div className="flex gap-2"><span className={`rounded-full px-2 py-1 text-xs font-semibold ${submission.late ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-600"}`}>{submission.late ? "Late" : "On time"}</span>{submission.gradedAt && <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-700">Graded</span>}</div></div>
                                <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{submission.responseText || "No written response."}</p>
                                {submission.hasAttachment && <div className="flex flex-wrap gap-4"><button type="button" onClick={() => void openAttachmentPreview("submission", submission.id, submission.attachmentName ?? "student-attachment")} className="inline-flex items-center gap-2 text-sm font-semibold text-brand"><Eye size={15} /> View attachment</button><button type="button" onClick={() => void downloadSubmissionAttachment(submission.id, submission.attachmentName ?? "student-attachment").catch(() => toast.error("Could not download the student's attachment."))} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600"><FileUp size={15} /> Download</button></div>}
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                    <label className="text-xs font-semibold text-slate-600">Marks earned<input type="number" min="0" step="0.01" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" value={value.marks} onChange={(event) => setGradeValues((old) => ({ ...old, [submission.id]: { ...value, marks: event.target.value } }))} /></label>
                                    <label className="text-xs font-semibold text-slate-600">Maximum marks<input type="number" min="0.01" step="0.01" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" value={value.maxMarks} onChange={(event) => setGradeValues((old) => ({ ...old, [submission.id]: { ...value, maxMarks: event.target.value } }))} /></label>
                                    <label className="text-xs font-semibold text-slate-600">Feedback<input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" value={value.feedback} onChange={(event) => setGradeValues((old) => ({ ...old, [submission.id]: { ...value, feedback: event.target.value } }))} placeholder="Optional feedback" /></label>
                                </div>
                                <button type="button" onClick={() => void saveGrade(submission)} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover">Save grade and feedback</button>
                            </article>;
                        })}
                </div>
            </section></div>}

            {deleteCandidate && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !deleting) setDeleteCandidate(null); }}><section role="alertdialog" aria-modal="true" aria-labelledby="delete-assignment-title" aria-describedby="delete-assignment-description" className="w-full max-w-lg rounded-2xl border border-rose-100 bg-white p-6 shadow-2xl"><div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600"><Trash2 size={22} /></div><h2 id="delete-assignment-title" className="mt-4 text-xl font-bold text-slate-900">Delete assignment?</h2><p id="delete-assignment-description" className="mt-2 text-sm leading-6 text-slate-600">{deleteCandidate.status === "PUBLISHED" ? <>You are about to delete <strong>{deleteCandidate.title}</strong>. This permanently removes the assignment, student submissions, grades, and stored attachments. This action cannot be undone.</> : <>You are about to delete draft <strong>{deleteCandidate.title}</strong>. This action cannot be undone.</>}</p><div className="mt-6 flex justify-end gap-3"><button type="button" disabled={deleting} onClick={() => setDeleteCandidate(null)} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">Cancel</button><button type="button" disabled={deleting} onClick={() => void confirmRemove()} className="rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60">{deleting ? "Deleting…" : "Delete permanently"}</button></div></section></div>}

            {(previewLoading || previewAttachment) && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { setPreviewAttachment(null); setPreviewLoading(false); } }}><section role="dialog" aria-modal="true" aria-labelledby="attachment-preview-title" className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"><header className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4"><div className="flex min-w-0 items-center gap-3"><span className="rounded-lg bg-brand-soft p-2 text-brand"><FileText size={19} /></span><div className="min-w-0"><h2 id="attachment-preview-title" className="truncate font-semibold text-slate-900">Attachment preview</h2><p className="truncate text-xs text-slate-500">{previewAttachment?.name ?? "Loading attachment…"}</p></div></div><button type="button" onClick={() => { setPreviewAttachment(null); setPreviewLoading(false); }} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close attachment preview"><X size={20} /></button></header><div className="min-h-64 overflow-auto p-4">{previewLoading ? <p className="p-12 text-center text-sm text-slate-500">Loading attachment…</p> : previewAttachment && (previewAttachment.contentType.startsWith("image/") ? <img src={previewAttachment.url} alt={previewAttachment.name} className="mx-auto max-h-[70vh] max-w-full object-contain" /> : previewAttachment.contentType === "application/pdf" || previewAttachment.contentType.startsWith("text/") ? <iframe title={previewAttachment.name} src={previewAttachment.url} className="h-[70vh] w-full rounded-lg border border-slate-200" /> : previewAttachment.contentType.startsWith("video/") ? <video controls src={previewAttachment.url} className="mx-auto max-h-[70vh] max-w-full" /> : previewAttachment.contentType.startsWith("audio/") ? <audio controls src={previewAttachment.url} className="mx-auto mt-12 w-full max-w-xl" /> : <div className="mx-auto max-w-xl p-10 text-center"><FileText size={38} className="mx-auto text-slate-300" /><h3 className="mt-3 font-semibold text-slate-800">Preview isn’t available for this file type</h3><p className="mt-2 text-sm text-slate-500">You can still download “{previewAttachment.name}” and open it with a compatible application.</p><button type="button" onClick={() => void (previewAttachment.kind === "submission" ? downloadSubmissionAttachment(previewAttachment.id, previewAttachment.name) : downloadAssignmentAttachment(previewAttachment.id, previewAttachment.name)).catch(() => toast.error("Could not download attachment."))} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white"><Download size={16} /> Download attachment</button></div>)}</div><footer className="flex justify-end border-t border-slate-200 px-5 py-3"><button type="button" onClick={() => { setPreviewAttachment(null); setPreviewLoading(false); }} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">Close</button></footer></section></div>}
            <ContextualReportButton report="assignments" />
        </div>
    );
}
