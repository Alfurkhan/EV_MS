import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Check, CheckCircle2, Clock3, RefreshCw, X } from "lucide-react";
import toast from "react-hot-toast";
import { getAcademicYears } from "../services/academicYearService";
import { getGradesByAcademicYear, type Grade } from "../services/gradeService";
import { getSectionsByGrade, type Section } from "../services/sectionService";
import { getAllSubjects, type Subject } from "../services/subjectService";
import {
    approveSubjectCreationRequest, getSubjectCreationRequests, rejectSubjectCreationRequest,
    type SubjectCreationRequest, type SubjectRequestGradeSections,
} from "../../courses/services/subjectCreationRequestService";

type GradeChoice = Grade & { sections: Section[] };
const statusClass: Record<SubjectCreationRequest["status"], string> = {
    PENDING: "border-amber-200 bg-amber-50 text-amber-700",
    APPROVED: "border-emerald-200 bg-emerald-50 text-emerald-700",
    REJECTED: "border-rose-200 bg-rose-50 text-rose-700",
};

export default function SubjectCreationRequestsPanel() {
    const [requests, setRequests] = useState<SubjectCreationRequest[]>([]);
    const [subjects, setSubjects] = useState<Subject[]>([]);
    const [loading, setLoading] = useState(true);
    const [reviewing, setReviewing] = useState(false);
    const [selected, setSelected] = useState<SubjectCreationRequest | null>(null);
    const [grades, setGrades] = useState<GradeChoice[]>([]);
    const [sectionSelection, setSectionSelection] = useState<Record<number, number[]>>({});
    const [subjectId, setSubjectId] = useState("");
    const [rejectTarget, setRejectTarget] = useState<SubjectCreationRequest | null>(null);
    const [reason, setReason] = useState("");

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [rows, subjectRows] = await Promise.all([getSubjectCreationRequests(), getAllSubjects()]);
            setRequests(rows);
            setSubjects(subjectRows);
        } catch (error: any) {
            toast.error(error?.response?.data?.message || "Unable to load Faculty subject requests.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { void load(); }, [load]);

    const openReview = async (request: SubjectCreationRequest) => {
        setSelected(request);
        setSubjectId("");
        setSectionSelection({});
        setGrades([]);
        try {
            const yearGrades = await getGradesByAcademicYear(request.academicYearId);
            const choices = await Promise.all(yearGrades.filter((grade) => grade.active).map(async (grade) => ({
                ...grade, sections: (await getSectionsByGrade(grade.id)).filter((section) => section.active),
            })));
            setGrades(choices);
            const initial: Record<number, number[]> = {};
            request.gradeAssignments.forEach((item) => {
                initial[item.gradeId] = [...(initial[item.gradeId] ?? []), item.sectionId];
            });
            setSectionSelection(initial);
            const match = subjects.find((item) =>
                item.name.trim().toLowerCase() === request.name.trim().toLowerCase()
                || item.code.trim().toLowerCase() === request.code.trim().toLowerCase()
            );
            if (match) setSubjectId(String(match.id));
        } catch (error: any) {
            toast.error(error?.response?.data?.message || "Unable to load Grades and Sections for review.");
            setSelected(null);
        }
    };

    const selectedSubject = useMemo(() => subjects.find((item) => String(item.id) === subjectId), [subjects, subjectId]);

    const toggleSection = (gradeId: number, sectionId: number) => {
        setSectionSelection((current) => {
            const next = new Set(current[gradeId] ?? []);
            if (next.has(sectionId)) next.delete(sectionId); else next.add(sectionId);
            return { ...current, [gradeId]: [...next] };
        });
    };

    const approve = async () => {
        if (!selected) return;
        const gradeAssignments: SubjectRequestGradeSections[] = Object.entries(sectionSelection)
            .map(([gradeId, sectionIds]) => ({ gradeId: Number(gradeId), sectionIds }))
            .filter((item) => item.sectionIds.length > 0);
        if (!gradeAssignments.length) {
            toast.error("Keep at least one Grade and Section selected.");
            return;
        }
        setReviewing(true);
        try {
            await approveSubjectCreationRequest(selected.id, {
                subjectId: subjectId ? Number(subjectId) : undefined,
                gradeAssignments,
            });
            toast.success(selectedSubject
                ? `Request approved and linked to ${selectedSubject.name}.`
                : "Request approved. Subject and Faculty assignments created.");
            setSelected(null);
            await load();
        } catch (error: any) {
            toast.error(error?.response?.data?.message || error?.response?.data?.errorCode || "Unable to approve this request.");
        } finally {
            setReviewing(false);
        }
    };

    const reject = async () => {
        if (!rejectTarget) return;
        if (!reason.trim()) {
            toast.error("Enter a reason before rejecting this request.");
            return;
        }
        setReviewing(true);
        try {
            await rejectSubjectCreationRequest(rejectTarget.id, reason.trim());
            toast.success("Subject request rejected.");
            setRejectTarget(null);
            setReason("");
            await load();
        } catch (error: any) {
            toast.error(error?.response?.data?.message || "Unable to reject this request.");
        } finally {
            setReviewing(false);
        }
    };

    return (
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-xl font-bold text-slate-900">Faculty Subject Requests</h2>
                    <p className="mt-1 text-sm text-slate-500">Review proposed subjects and teaching sections before they become available.</p>
                </div>
                <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"><RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh</button>
            </div>
            {loading ? <div className="py-8 text-center text-sm text-slate-500">Loading requests…</div>
                : requests.length === 0 ? <div className="mt-4 rounded-xl border border-dashed border-slate-200 py-9 text-center"><Clock3 size={24} className="mx-auto text-slate-300" /><p className="mt-2 text-sm font-medium text-slate-700">No subject requests</p><p className="mt-1 text-xs text-slate-500">Faculty-submitted requests will appear here.</p></div>
                : <div className="mt-4 space-y-3">
                    {requests.map((request) => (
                        <article key={request.id} className="rounded-xl border border-slate-200 p-4">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-slate-900">{request.name}</h3><span className="text-xs text-slate-500">{request.code}</span></div>
                                    <p className="mt-1 text-xs text-slate-500">{request.facultyName} · {request.facultyEmail} · {request.academicYearName}</p>
                                    <p className="mt-2 text-sm text-slate-600">{request.description || "No description provided."}</p>
                                    <p className="mt-2 text-xs text-slate-500">Proposed: {request.gradeAssignments.map((item) => `${item.gradeName} / Section ${item.sectionName}`).join(", ")}</p>
                                    {request.status === "REJECTED" && request.rejectionReason && <p className="mt-2 text-xs text-rose-700">Reason: {request.rejectionReason}</p>}
                                    {request.status === "APPROVED" && <p className="mt-2 text-xs text-emerald-700">Linked subject: {request.subjectName ?? "Approved"}</p>}
                                </div>
                                <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${statusClass[request.status]}`}>{request.status}</span>
                            </div>
                            {request.status === "PENDING" && <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                                <button type="button" onClick={() => { setRejectTarget(request); setReason(""); }} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"><X size={14} /> Reject</button>
                                <button type="button" onClick={() => void openReview(request)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-xs font-semibold text-white hover:bg-brand-hover"><Check size={14} /> Review & Approve</button>
                            </div>}
                        </article>
                    ))}
                </div>}

            {selected && (
                <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4">
                    <section role="dialog" aria-modal="true" aria-labelledby="subject-request-review-title" className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl">
                        <header className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
                            <div><h3 id="subject-request-review-title" className="font-semibold text-slate-900">Review Subject Request</h3><p className="mt-1 text-xs text-slate-500">{selected.facultyName} · {selected.academicYearName}</p></div>
                            <button type="button" onClick={() => setSelected(null)} disabled={reviewing} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button>
                        </header>
                        <div className="max-h-[65vh] space-y-5 overflow-y-auto px-6 py-5">
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Requested Subject</p><p className="mt-1 font-semibold text-slate-800">{selected.name}</p></div>
                                <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Subject Code</p><p className="mt-1 font-semibold text-slate-800">{selected.code}</p></div>
                            </div>
                            <label className="block space-y-1.5 text-sm font-medium text-slate-700">Link to an existing subject (optional)
                                <select value={subjectId} onChange={(event) => setSubjectId(event.target.value)} disabled={reviewing} className="w-full rounded-xl border border-slate-200 bg-transparent px-3.5 py-2.5 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15">
                                    <option value="">Create a new subject from this request</option>
                                    {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name} ({subject.code}){subject.active ? "" : " · Inactive"}</option>)}
                                </select>
                            </label>
                            {selectedSubject && <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800"><AlertCircle size={15} className="mt-0.5 shrink-0" />Approval will reuse <strong>{selectedSubject.name}</strong>; no duplicate subject record will be created.</p>}
                            <div>
                                <div className="mb-3"><h4 className="text-sm font-semibold text-slate-800">Confirm Grade and Section Assignments</h4><p className="mt-1 text-xs text-slate-500">Adjust the Faculty’s proposal if required. At least one section must remain selected.</p></div>
                                <div className="space-y-3">
                                    {grades.map((grade) => (
                                        <div key={grade.id} className="rounded-xl border border-slate-200 p-3">
                                            <div className="flex items-center justify-between"><p className="text-sm font-semibold text-slate-800">{grade.name}</p><span className="text-xs text-slate-500">{(sectionSelection[grade.id] ?? []).length} selected</span></div>
                                            <div className="mt-3 flex flex-wrap gap-2">
                                                {grade.sections.map((section) => {
                                                    const checked = (sectionSelection[grade.id] ?? []).includes(section.id);
                                                    return <label key={section.id} className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${checked ? "border-brand bg-brand-soft text-brand" : "border-slate-200 text-slate-600 hover:border-brand/40"}`}>
                                                        <input type="checkbox" checked={checked} onChange={() => toggleSection(grade.id, section.id)} disabled={reviewing} className="accent-[var(--ev-primary)]" /> Section {section.name}
                                                    </label>;
                                                })}
                                                {!grade.sections.length && <p className="text-xs text-slate-400">No active sections available.</p>}
                                            </div>
                                        </div>
                                    ))}
                                    {!grades.length && <p className="text-sm text-slate-500">No active Grades or Sections are available for this academic year.</p>}
                                </div>
                            </div>
                        </div>
                        <footer className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-6 py-4">
                            <button type="button" onClick={() => setSelected(null)} disabled={reviewing} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600">Cancel</button>
                            <button type="button" onClick={() => void approve()} disabled={reviewing || !grades.length} className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50"><CheckCircle2 size={15} />{reviewing ? "Approving…" : "Approve Request"}</button>
                        </footer>
                    </section>
                </div>
            )}

            {rejectTarget && (
                <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/45 p-4">
                    <section role="dialog" aria-modal="true" aria-labelledby="subject-request-reject-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600"><X size={19} /></div>
                        <h3 id="subject-request-reject-title" className="mt-4 text-lg font-bold text-slate-900">Reject Subject Request</h3>
                        <p className="mt-1 text-sm text-slate-500">Provide a reason that will be visible to {rejectTarget.facultyName}.</p>
                        <textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={4} maxLength={1000} disabled={reviewing} placeholder="Explain why this request cannot be approved…" className="mt-4 w-full resize-y rounded-xl border border-slate-200 bg-transparent px-3.5 py-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15" />
                        <div className="mt-1 text-right text-xs text-slate-400">{reason.length}/1000</div>
                        <div className="mt-5 flex justify-end gap-2">
                            <button type="button" onClick={() => setRejectTarget(null)} disabled={reviewing} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600">Cancel</button>
                            <button type="button" onClick={() => void reject()} disabled={reviewing || !reason.trim()} className="rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{reviewing ? "Rejecting…" : "Reject Request"}</button>
                        </div>
                    </section>
                </div>
            )}
        </section>
    );
}
