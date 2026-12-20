import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Check, ChevronDown, ClipboardList, Loader2, Plus, Power, Trash2, X } from "lucide-react";
import toast from "react-hot-toast";

import {
    assignSubjectToGrade,
    createSubject,
    deleteSubject,
    getAllSubjects,
    getSubjectsForGrade,
    removeSubjectFromGrade,
    updateSubject,
    type Subject,
} from "../services/subjectService";
import { getAcademicYears, type AcademicYear } from "../services/academicYearService";
import { getGradesByAcademicYear, type Grade } from "../services/gradeService";
import SubjectCreationRequestsPanel from "./SubjectCreationRequestsPanel";
import { getSubjectCreationRequests } from "../../courses/services/subjectCreationRequestService";

type GradeOption = Grade & { academicYearName: string };
type SubjectForm = { id: number | null; name: string; code: string; description: string; active: boolean; gradeIds: number[] };

const emptyForm: SubjectForm = { id: null, name: "", code: "", description: "", active: true, gradeIds: [] };

export default function AcademicSubjectManagementTab({ refreshKey = 0 }: { refreshKey?: number }) {
    const [subjects, setSubjects] = useState<Subject[]>([]);
    const [grades, setGrades] = useState<GradeOption[]>([]);
    const [selectableGrades, setSelectableGrades] = useState<GradeOption[]>([]);
    const [assignedGrades, setAssignedGrades] = useState<Record<number, number[]>>({});
    const [loading, setLoading] = useState(true);
    const [formOpen, setFormOpen] = useState(false);
    const [requestsOpen, setRequestsOpen] = useState(false);
    const [pendingRequestCount, setPendingRequestCount] = useState(0);
    const [form, setForm] = useState<SubjectForm>(emptyForm);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<Subject | null>(null);
    const lastRefreshKey = useRef(refreshKey);

    // Load the pending count on page entry, without requiring the dropdown to be opened.
    useEffect(() => {
        let cancelled = false;
        getSubjectCreationRequests()
            .then((requests) => {
                if (!cancelled) setPendingRequestCount(requests.filter((request) => request.status === "PENDING").length);
            })
            .catch(() => {
                // The dropdown retains its own error toast and retry behavior.
            });
        return () => { cancelled = true; };
    }, []);

    const loadData = async (refresh = false) => {
        if (!refresh) setLoading(true);
        try {
            const [years, subjectRows] = await Promise.all([getAcademicYears(), getAllSubjects()]);
            const gradeRowsByYear = await Promise.all(years.map(async (year: AcademicYear) => ({
                yearId: year.id,
                yearName: year.name,
                rows: await getGradesByAcademicYear(year.id),
            })));
            const gradeOptions: GradeOption[] = gradeRowsByYear.flatMap(({ yearName, rows }) =>
                rows.map((grade) => ({ ...grade, academicYearName: yearName }))
            );
            const activeYearIds = new Set(years.filter((year) => year.active).map((year) => year.id));
            const activeYearGradeOptions = gradeOptions.filter((grade) => activeYearIds.has(grade.academicYearId) && grade.active);
            const gradeSubjectRows = await Promise.all(gradeOptions.map(async (grade) => ({
                gradeId: grade.id,
                subjects: await getSubjectsForGrade(grade.id),
            })));
            const map: Record<number, number[]> = {};
            for (const item of gradeSubjectRows) {
                for (const subject of item.subjects) {
                    map[subject.id] = [...(map[subject.id] ?? []), item.gradeId];
                }
            }
            setSubjects(subjectRows);
            setGrades(gradeOptions);
            setSelectableGrades(activeYearGradeOptions);
            setAssignedGrades(map);
        } catch (error: any) {
            console.error(error);
            toast.error(error?.response?.data?.message || "Unable to load academic subjects.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { void loadData(); }, []);

    useEffect(() => {
        if (lastRefreshKey.current !== refreshKey) {
            lastRefreshKey.current = refreshKey;
            void loadData(true);
        }
    }, [refreshKey]);

    const gradeLookup = useMemo(() => new Map(grades.map((grade) => [grade.id, grade])), [grades]);

    const openCreate = () => {
        setForm(emptyForm);
        setFormOpen(true);
    };

    const openEdit = (subject: Subject) => {
        setForm({
            id: subject.id,
            name: subject.name,
            code: subject.code,
            description: subject.description ?? "",
            active: subject.active,
            gradeIds: assignedGrades[subject.id] ?? [],
        });
        setFormOpen(true);
    };

    const toggleGrade = (gradeId: number) => {
        setForm((current) => ({
            ...current,
            gradeIds: current.gradeIds.includes(gradeId)
                ? current.gradeIds.filter((id) => id !== gradeId)
                : [...current.gradeIds, gradeId],
        }));
    };

    const saveSubject = async () => {
        if (!form.name.trim() || !form.code.trim()) {
            toast.error("Subject Name and Subject Code are required.");
            return;
        }
        setSaving(true);
        try {
            let subjectId = form.id;
            if (subjectId === null) {
                const created = await createSubject({
                    name: form.name.trim(),
                    code: form.code.trim(),
                    description: form.description.trim() || undefined,
                    active: form.active,
                });
                subjectId = created.id;
                // Keep the newly created record attached to the form if a later
                // Grade-link request fails, so retrying cannot create a duplicate.
                setForm((current) => ({ ...current, id: created.id }));
            } else {
                await updateSubject(subjectId, {
                    name: form.name.trim(),
                    code: form.code.trim(),
                    description: form.description.trim() || undefined,
                    active: form.active,
                });
            }

            const previousGradeIds = form.id === null ? [] : (assignedGrades[subjectId] ?? []);
            const additions = form.gradeIds.filter((id) => !previousGradeIds.includes(id));
            const removals = previousGradeIds.filter((id) => !form.gradeIds.includes(id));
            for (const gradeId of additions) await assignSubjectToGrade(subjectId, gradeId);
            for (const gradeId of removals) await removeSubjectFromGrade(subjectId, gradeId);

            toast.success(form.id === null ? "Subject created and assigned to selected Grades." : "Subject updated successfully.");
            setFormOpen(false);
            setForm(emptyForm);
            await loadData(true);
        } catch (error: any) {
            console.error(error);
            toast.error(error?.response?.data?.message || error?.response?.data?.errorCode || "Unable to save the subject. Please review the selected Grades.");
            await loadData(true);
        } finally {
            setSaving(false);
        }
    };

    const confirmDelete = async () => {
        if (!deleteTarget) return;
        setDeleting(true);
        try {
            await deleteSubject(deleteTarget.id);
            toast.success("Subject deleted successfully.");
            setDeleteTarget(null);
            await loadData(true);
        } catch (error: any) {
            toast.error(error?.response?.data?.message || error?.response?.data?.errorCode || "Unable to delete this subject. It may still be in use.");
        } finally {
            setDeleting(false);
        }
    };

    if (loading) {
        return <div className="flex min-h-56 items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white text-sm text-slate-500"><Loader2 size={19} className="animate-spin text-brand" /> Loading subjects and grade assignments…</div>;
    }

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-xl font-bold text-slate-900">Subjects</h2>
                    <p className="mt-1 text-sm text-slate-500">Create subjects, manage their details and assign them to one or more Grades.</p>
                </div>
                <div className="relative flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => setRequestsOpen((value) => !value)} aria-expanded={requestsOpen}
                        className="relative inline-flex items-center gap-2 rounded-xl border border-brand/25 bg-white px-4 py-2.5 text-sm font-semibold text-brand shadow-sm transition hover:bg-brand-soft/50">
                        <ClipboardList size={16} /> Requests
                        {pendingRequestCount > 0 && <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-rose-600 px-1.5 py-0.5 text-[11px] font-bold leading-4 text-white">{pendingRequestCount > 99 ? "99+" : pendingRequestCount}</span>}
                        <ChevronDown size={15} className={`transition-transform ${requestsOpen ? "rotate-180" : ""}`} />
                    </button>
                    <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-hover"><Plus size={16} /> Create Subject</button>
                </div>
            </div>

            {requestsOpen && (
                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-5 py-4">
                        <div>
                            <p className="font-semibold text-slate-900">Faculty Subject Requests</p>
                            <p className="mt-0.5 text-sm text-slate-500">Review and approve proposed subjects and teaching sections.</p>
                        </div>
                        {pendingRequestCount > 0 && <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">{pendingRequestCount} pending</span>}
                    </div>
                    <div className="max-h-[min(65vh,34rem)] overflow-y-auto overscroll-contain">
                        <SubjectCreationRequestsPanel onPendingCountChange={setPendingRequestCount} />
                    </div>
                </section>
            )}

            {subjects.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
                    <BookOpen size={30} className="mx-auto text-slate-300" />
                    <p className="mt-3 font-semibold text-slate-800">No subjects created yet</p>
                    <p className="mt-1 text-sm text-slate-500">Create your first subject and assign it to the required Grades.</p>
                    <button type="button" onClick={openCreate} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white"><Plus size={16} /> Create Subject</button>
                </div>
            ) : (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[900px] text-left">
                            <thead className="bg-brand-soft/60">
                                <tr>
                                    {["Subject", "Code", "Description", "Assigned Grades", "Status", "Actions"].map((heading) => <th key={heading} className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-brand">{heading}</th>)}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {subjects.map((subject) => {
                                    const subjectGradeIds = (assignedGrades[subject.id] ?? []).filter((id) => { const grade = gradeLookup.get(id); return !!grade && selectableGrades.some((activeGrade) => activeGrade.id === grade.id); });
                                    return (
                                        <tr key={subject.id} className="transition hover:bg-slate-50">
                                            <td className="px-6 py-4"><div className="flex items-center gap-3"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand"><BookOpen size={18} /></div><p className="font-semibold text-slate-800">{subject.name}</p></div></td>
                                            <td className="px-6 py-4"><span className="rounded-lg bg-brand-soft px-3 py-1.5 text-sm font-medium text-brand">{subject.code}</span></td>
                                            <td className="px-6 py-4 align-top"><p className="min-w-[220px] max-w-sm whitespace-normal break-words text-sm leading-5 text-slate-500">{subject.description || "No description available."}</p></td>
                                            <td className="px-6 py-4 align-top"><div className="flex min-w-[190px] flex-col items-start gap-1.5">{subjectGradeIds.length ? subjectGradeIds.map((id) => {
                                                const grade = gradeLookup.get(id);
                                                return <span key={id} className="whitespace-nowrap rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand">{grade ? grade.name : "Grade"}{grade?.academicYearName ? <span className="ml-1 font-normal text-brand/70">· {grade.academicYearName}</span> : null}</span>;
                                            }) : <span className="text-sm text-slate-400">No Grades assigned</span>}</div></td>
                                            <td className="px-6 py-4"><span className={subject.active ? "inline-flex rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700" : "inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500"}>{subject.active ? "Active" : "Inactive"}</span></td>
                                            <td className="px-6 py-4 text-right"><button type="button" onClick={() => openEdit(subject)} className="rounded-lg px-3 py-2 text-sm font-medium text-brand transition hover:bg-brand-soft">Manage</button></td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            

            {formOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4">
                    <section role="dialog" aria-modal="true" aria-labelledby="subject-form-title" className="my-auto w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-2xl">
                        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
                            <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand"><BookOpen size={19} /></div><div><h3 id="subject-form-title" className="font-semibold text-slate-900">{form.id === null ? "Create Subject" : "Manage Subject"}</h3><p className="text-xs text-slate-500">Enter subject details and select the Grades where it belongs.</p></div></div>
                            <button type="button" onClick={() => setFormOpen(false)} disabled={saving} aria-label="Close form" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"><X size={18} /></button>
                        </div>
                        <div className="max-h-[calc(100vh-12rem)] space-y-5 overflow-y-auto px-6 py-5">
                            <div className="grid gap-4 sm:grid-cols-2">
                                <label className="space-y-1.5 text-sm font-medium text-slate-700">Subject Name<input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="e.g. Mathematics" className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15" /></label>
                                <label className="space-y-1.5 text-sm font-medium text-slate-700">Subject Code<input value={form.code} onChange={(event) => setForm((current) => ({ ...current, code: event.target.value }))} placeholder="e.g. MAT101" className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15" /></label>
                            </div>
                            <label className="block space-y-1.5 text-sm font-medium text-slate-700">Subject Description<textarea value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} rows={3} placeholder="Briefly describe this subject…" className="w-full resize-y rounded-xl border border-slate-200 px-3.5 py-2.5 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15" /></label>
                            <div>
                                <h3 className="mb-4 text-sm font-semibold text-slate-800">Status</h3>
                                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                                    <div>
                                        <p className="text-sm font-medium text-slate-800">Subject Status</p>
                                        <p className="mt-1 text-xs text-slate-500">{form.active ? "This subject is currently active." : "This subject is currently inactive."}</p>
                                    </div>
                                    <button type="button" onClick={() => setForm((current) => ({ ...current, active: !current.active }))} disabled={saving || deleting}
                                        className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${form.active ? "bg-red-50 text-red-600 hover:bg-red-100" : "bg-green-50 text-green-600 hover:bg-green-100"}`}>
                                        <Power size={16} />{form.active ? "Deactivate" : "Activate"}
                                    </button>
                                </div>
                            </div>
                            <div>
                                <div className="mb-3 flex items-center justify-between"><div><p className="text-sm font-semibold text-slate-800">Assign to Grades</p><p className="text-xs text-slate-500">You can select multiple Grades in one operation.</p></div><span className="text-xs font-medium text-brand">{form.gradeIds.length} selected</span></div>
                                {selectableGrades.length === 0 ? <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500">Create or activate an academic year and add at least one active Grade before assigning subjects.</p> : <div className="grid gap-2 sm:grid-cols-2">{selectableGrades.map((grade) => <label key={grade.id} className={form.gradeIds.includes(grade.id) ? "flex cursor-pointer items-center gap-3 rounded-xl border border-brand bg-brand-soft/60 px-3 py-3" : "flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-3 py-3 transition hover:border-brand/40"}><input type="checkbox" checked={form.gradeIds.includes(grade.id)} onChange={() => toggleGrade(grade.id)} className="accent-[var(--ev-primary)]" /><span className="min-w-0"><span className="block text-sm font-semibold text-slate-800">{grade.name}</span><span className="block text-xs text-slate-500">{grade.academicYearName}</span></span>{form.gradeIds.includes(grade.id) ? <Check size={16} className="ml-auto text-brand" /> : null}</label>)}</div>}
                            </div>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4">
                            {form.id !== null ? <button type="button" onClick={() => { const target = subjects.find((item) => item.id === form.id); if (target) setDeleteTarget(target); setFormOpen(false); }} disabled={saving} className="inline-flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50"><Trash2 size={16} /> Delete Subject</button> : <span />}
                            <div className="flex gap-2"><button type="button" onClick={() => setFormOpen(false)} disabled={saving} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-white">Cancel</button><button type="button" onClick={() => void saveSubject()} disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50"><Plus size={16} />{saving ? "Saving…" : form.id === null ? "Create Subject" : "Save Changes"}</button></div>
                        </div>
                    </section>
                </div>
            )}

            {deleteTarget && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/45 p-4">
                    <section role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-600"><Trash2 size={19} /></div>
                        <h3 className="mt-4 text-lg font-bold text-slate-900">Delete Subject?</h3>
                        <p className="mt-2 text-sm leading-6 text-slate-600">Are you sure you want to delete <strong>{deleteTarget.name}</strong>? Existing academic or teaching records may prevent deletion.</p>
                        <div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setDeleteTarget(null)} disabled={deleting} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600">Cancel</button><button type="button" onClick={() => void confirmDelete()} disabled={deleting} className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Trash2 size={15} />{deleting ? "Deleting…" : "Delete Subject"}</button></div>
                    </section>
                </div>
            )}
        </div>
    );
}
