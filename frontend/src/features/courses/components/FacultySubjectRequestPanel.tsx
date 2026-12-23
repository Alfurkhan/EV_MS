import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, BookOpen, CheckCircle2, ChevronDown, Clock3, Plus, X, Send } from "lucide-react";
import toast from "react-hot-toast";
import { getActiveAcademicYear, type AcademicYear } from "../../academic/services/academicYearService";
import { getGradesByAcademicYear, type Grade } from "../../academic/services/gradeService";
import { getSectionsByGrade, type Section } from "../../academic/services/sectionService";
import { getAllSubjects, type Subject } from "../services/subjectService";
import {
    getMySubjectCreationRequests, submitSubjectCreationRequest,
    type SubjectCreationRequest, type SubjectRequestGradeSections,
} from "../services/subjectCreationRequestService";

type GradeChoice = Grade & { sections: Section[] };

const statusStyle: Record<SubjectCreationRequest["status"], string> = {
    PENDING: "border-amber-200 bg-amber-50 text-amber-700",
    APPROVED: "border-emerald-200 bg-emerald-50 text-emerald-700",
    REJECTED: "border-rose-200 bg-rose-50 text-rose-700",
};

export default function FacultySubjectRequestPanel({ openCreateRequest = false }: { openCreateRequest?: boolean }) {
    const [requests, setRequests] = useState<SubjectCreationRequest[]>([]);
    const [year, setYear] = useState<AcademicYear | null>(null);
    const [grades, setGrades] = useState<GradeChoice[]>([]);
    const [existingSubjects, setExistingSubjects] = useState<Subject[]>([]);
    const [open, setOpen] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [name, setName] = useState("");
    const [code, setCode] = useState("");
    const [description, setDescription] = useState("");
    const [selected, setSelected] = useState<Record<number, number[]>>({});

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [activeYear, history, subjects] = await Promise.all([
                getActiveAcademicYear(), getMySubjectCreationRequests(), getAllSubjects(),
            ]);
            const gradeRows = await getGradesByAcademicYear(activeYear.id);
            const activeGrades = gradeRows.filter((grade) => grade.active);
            const choices = await Promise.all(activeGrades.map(async (grade) => ({
                ...grade,
                sections: (await getSectionsByGrade(grade.id)).filter((section) => section.active),
            })));
            setYear(activeYear);
            setRequests(history);
            setExistingSubjects(subjects);
            setGrades(choices);
        } catch (error: any) {
            toast.error(error?.response?.data?.message || "Unable to load subject request information.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { void load(); }, [load]);

    useEffect(() => {
        if (openCreateRequest && !loading && year) {
            setExpanded(true);
            setOpen(true);
        }
    }, [openCreateRequest, loading, year]);

    const duplicate = useMemo(() => existingSubjects.find((subject) =>
        subject.name.trim().toLowerCase() === name.trim().toLowerCase()
        || subject.code.trim().toLowerCase() === code.trim().toLowerCase()
    ), [existingSubjects, name, code]);

    const toggleSection = (gradeId: number, sectionId: number) => {
        setSelected((current) => {
            const next = new Set(current[gradeId] ?? []);
            if (next.has(sectionId)) next.delete(sectionId); else next.add(sectionId);
            return { ...current, [gradeId]: [...next] };
        });
    };

    const close = () => {
        setOpen(false);
        setName(""); setCode(""); setDescription(""); setSelected({});
    };

    const submit = async () => {
        if (!name.trim() || !code.trim()) {
            toast.error("Subject name and subject code are required.");
            return;
        }
        const gradeAssignments: SubjectRequestGradeSections[] = Object.entries(selected)
            .map(([gradeId, sectionIds]) => ({ gradeId: Number(gradeId), sectionIds }))
            .filter((item) => item.sectionIds.length > 0);
        if (!gradeAssignments.length) {
            toast.error("Select at least one Grade and Section.");
            return;
        }
        setSaving(true);
        try {
            await submitSubjectCreationRequest({
                name: name.trim(), code: code.trim(), description: description.trim() || undefined, gradeAssignments,
            });
            toast.success("Subject request submitted for Admin approval.");
            close();
            await load();
        } catch (error: any) {
            toast.error(error?.response?.data?.message || error?.response?.data?.errorCode || "Unable to submit the subject request.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 p-5">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand"><BookOpen size={19} /></div>
                    <button type="button" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}
                        className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left">
                        <span><span className="block font-semibold text-slate-900">Subject Requests</span>
                            <span className="mt-0.5 block text-sm text-slate-500">Create a subject request and track Admin decisions.</span></span>
                        <ChevronDown size={18} className={`shrink-0 text-slate-400 transition-transform ${expanded ? "rotate-180" : ""}`} />
                    </button>
                </div>
                <button type="button" onClick={() => { setExpanded(true); setOpen(true); }} disabled={!year || loading}
                    className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-hover disabled:opacity-50">
                    <Plus size={16} /> Create Subject
                </button>
            </div>

            {expanded && <div className="border-t border-slate-100 px-5 pb-5 pt-4">
                {loading ? <div className="py-7 text-center text-sm text-slate-500">Loading your requests…</div>
                    : requests.length === 0 ? <div className="rounded-xl border border-dashed border-slate-200 py-7 text-center">
                        <Clock3 size={23} className="mx-auto text-slate-300" />
                        <p className="mt-2 text-sm font-medium text-slate-700">No subject requests yet</p>
                        <p className="mt-1 text-xs text-slate-500">Your submitted requests and Admin decisions will appear here.</p>
                    </div>
                    : <div className="space-y-2">
                        {requests.map((request) => (
                            <article key={request.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3">
                                <div className="min-w-0">
                                    <p className="font-semibold text-slate-800">{request.name} <span className="font-normal text-slate-500">· {request.code}</span></p>
                                    <p className="mt-1 text-xs text-slate-500">{request.academicYearName} · {request.gradeAssignments.map((item) => `${item.gradeName} / ${item.sectionName}`).join(", ")}</p>
                                    {request.status === "REJECTED" && request.rejectionReason && <p className="mt-2 flex items-start gap-1.5 text-xs text-rose-700"><AlertCircle size={14} className="mt-0.5 shrink-0" />{request.rejectionReason}</p>}
                                    {request.status === "APPROVED" && <p className="mt-1 flex items-center gap-1 text-xs text-emerald-700"><CheckCircle2 size={13} /> Approved and assigned</p>}
                                </div>
                                <span className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold ${statusStyle[request.status]}`}>{request.status}</span>
                            </article>
                        ))}
                    </div>}
            </div>}

            {open && (
                <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4">
                    <section role="dialog" aria-modal="true" aria-labelledby="faculty-subject-request-title" className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
                        <header className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
                            <div><h3 id="faculty-subject-request-title" className="font-semibold text-slate-900">Create Subject Request</h3>
                                <p className="mt-1 text-xs text-slate-500">For {year?.name ?? "the active academic year"} · Subject becomes available after Admin approval.</p></div>
                            <button type="button" onClick={close} disabled={saving} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button>
                        </header>
                        <div className="max-h-[65vh] space-y-5 overflow-y-auto px-6 py-5">
                            <div className="grid gap-4 sm:grid-cols-2">
                                <label className="space-y-1.5 text-sm font-medium text-slate-700">Subject Name
                                    <input value={name} onChange={(event) => setName(event.target.value)} disabled={saving} placeholder="e.g. Mathematics" className="w-full rounded-xl border border-slate-200 bg-transparent px-3.5 py-2.5 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15" />
                                </label>
                                <label className="space-y-1.5 text-sm font-medium text-slate-700">Subject Code
                                    <input value={code} onChange={(event) => setCode(event.target.value)} disabled={saving} placeholder="e.g. MAT101" className="w-full rounded-xl border border-slate-200 bg-transparent px-3.5 py-2.5 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15" />
                                </label>
                            </div>
                            <label className="block space-y-1.5 text-sm font-medium text-slate-700">Description
                                <textarea value={description} onChange={(event) => setDescription(event.target.value)} disabled={saving} rows={3} placeholder="Briefly describe the subject…" className="w-full resize-y rounded-xl border border-slate-200 bg-transparent px-3.5 py-2.5 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15" />
                            </label>
                            {duplicate && <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800"><AlertCircle size={15} className="mt-0.5 shrink-0" />A subject with a matching name or code already exists: <strong>{duplicate.name} ({duplicate.code})</strong>. You may still submit this request; Admin can link it to the existing subject instead of creating a duplicate.</p>}
                            <div>
                                <div className="mb-3"><h4 className="text-sm font-semibold text-slate-800">Proposed Grades and Sections</h4><p className="mt-1 text-xs text-slate-500">Choose one or more sections under each active Grade. Admin can review or adjust these before approval.</p></div>
                                <div className="space-y-3">
                                    {grades.map((grade) => (
                                        <div key={grade.id} className="rounded-xl border border-slate-200 p-3">
                                            <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold text-slate-800">{grade.name}</p><span className="text-xs text-slate-500">{(selected[grade.id] ?? []).length} selected</span></div>
                                            {grade.sections.length ? <div className="mt-3 flex flex-wrap gap-2">
                                                {grade.sections.map((section) => {
                                                    const checked = (selected[grade.id] ?? []).includes(section.id);
                                                    return <label key={section.id} className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${checked ? "border-brand bg-brand-soft text-brand" : "border-slate-200 text-slate-600 hover:border-brand/40"}`}>
                                                        <input type="checkbox" checked={checked} onChange={() => toggleSection(grade.id, section.id)} disabled={saving} className="accent-[var(--ev-primary)]" /> Section {section.name}
                                                    </label>;
                                                })}
                                            </div> : <p className="mt-2 text-xs text-slate-400">No active sections are available for this Grade.</p>}
                                        </div>
                                    ))}
                                    {!grades.length && <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500">No active Grades are available in the current academic year.</p>}
                                </div>
                            </div>
                        </div>
                        <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-slate-50 px-6 py-4">
                            <button type="button" onClick={close} disabled={saving} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-white">Cancel</button>
                            <button type="button" onClick={() => void submit()} disabled={saving || !grades.length} className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50"><Send size={15} />{saving ? "Submitting…" : "Submit for Approval"}</button>
                        </footer>
                    </section>
                </div>
            )}
        </section>
    );
}
