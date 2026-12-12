import { useEffect, useMemo, useState } from "react";
import { BookOpen, CalendarDays, ChevronDown, GraduationCap, Plus, RefreshCw, Trash2, Users, X } from "lucide-react";
import toast from "react-hot-toast";

import { getAcademicYears, type AcademicYear } from "../../academic/services/academicYearService";
import { getGradesByAcademicYear, type Grade } from "../../academic/services/gradeService";
import { getSectionsByGrade, type Section } from "../../academic/services/sectionService";
import { getSubjectsForGrade, type Subject as GradeSubject } from "../../academic/services/subjectService";
import { getFaculties, type Faculty } from "../../courses/services/subjectService";
import api from "../../../api/axios";

interface Assignment {
    id: number;
    academicYearId: number;
    academicYearName: string;
    facultyId: number;
    facultyName: string;
    facultyEmail: string;
    gradeId: number;
    gradeName: string;
    subjectId: number;
    subjectName: string;
    subjectCode: string;
    sectionId: number;
    sectionName: string;
}

type AssignmentGroup = {
    key: string;
    facultyName: string;
    academicYearName: string;
    gradeName: string;
    subjectName: string;
    subjectCode: string;
    rows: Assignment[];
};

export default function GradeAssignmentsTab({ refreshKey = 0 }: { refreshKey?: number }) {
    const [years, setYears] = useState<AcademicYear[]>([]);
    const [faculties, setFaculties] = useState<Faculty[]>([]);
    const [grades, setGrades] = useState<Grade[]>([]);
    const [sectionsByGrade, setSectionsByGrade] = useState<Record<number, Section[]>>({});
    const [subjectsByGrade, setSubjectsByGrade] = useState<Record<number, GradeSubject[]>>({});
    const [assignments, setAssignments] = useState<Assignment[]>([]);
    const [yearId, setYearId] = useState("");
    const [facultyId, setFacultyId] = useState("");
    const [selectedGradeIds, setSelectedGradeIds] = useState<number[]>([]);
    const [subjectId, setSubjectId] = useState("");
    const [sectionIdsByGrade, setSectionIdsByGrade] = useState<Record<number, number[]>>({});
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [removingId, setRemovingId] = useState<number | null>(null);
    const [confirmRemove, setConfirmRemove] = useState<Assignment | null>(null);
    const [createOpen, setCreateOpen] = useState(false);
    const [gradePickerOpen, setGradePickerOpen] = useState(false);

    const loadAssignments = async () => {
        const response = await api.get<Assignment[]>("/faculty-grade-assignments");
        setAssignments(response.data);
    };

    const loadInitial = async () => {
        setLoading(true);
        try {
            const [yearRows, facultyRows, assignmentRows] = await Promise.all([
                getAcademicYears(), getFaculties(), api.get<Assignment[]>("/faculty-grade-assignments")
            ]);
            setYears(yearRows);
            setFaculties(facultyRows);
            setAssignments(assignmentRows.data);
            const activeYear = yearRows.find((item) => item.active);
            if (activeYear) setYearId(String(activeYear.id));
        } catch {
            toast.error("Unable to load grade assignment data.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { void loadInitial(); }, []);

    useEffect(() => {
        if (refreshKey > 0) void loadAssignments().catch(() => toast.error("Unable to refresh grade assignments."));
    }, [refreshKey]);

    useEffect(() => {
        if (!yearId) {
            setGrades([]);
            setSectionsByGrade({});
            setSubjectsByGrade({});
            setSelectedGradeIds([]);
            setSectionIdsByGrade({});
            setSubjectId("");
            setGradePickerOpen(false);
            return;
        }
        setGrades([]);
        setSectionsByGrade({});
        setSubjectsByGrade({});
        setSelectedGradeIds([]);
        setSectionIdsByGrade({});
        setSubjectId("");
        setGradePickerOpen(false);
        let cancelled = false;
        const loadGradeOptions = async () => {
            try {
                const gradeRows = (await getGradesByAcademicYear(Number(yearId))).filter((row) => row.active);
                const details = await Promise.all(gradeRows.map(async (grade) => {
                    const [subjectRows, sectionRows] = await Promise.all([
                        getSubjectsForGrade(grade.id),
                        getSectionsByGrade(grade.id),
                    ]);
                    return {
                        gradeId: grade.id,
                        subjects: subjectRows.filter((row) => row.active),
                        sections: sectionRows.filter((row) => row.active),
                    };
                }));
                if (cancelled) return;
                setGrades(gradeRows);
                setSubjectsByGrade(Object.fromEntries(details.map((item) => [item.gradeId, item.subjects])));
                setSectionsByGrade(Object.fromEntries(details.map((item) => [item.gradeId, item.sections])));
                setSelectedGradeIds([]);
                setSectionIdsByGrade({});
                setSubjectId("");
                setGradePickerOpen(false);
            } catch {
                if (!cancelled) toast.error("Unable to load Grades, subjects or sections for this academic year.");
            }
        };
        void loadGradeOptions();
        return () => { cancelled = true; };
    }, [yearId]);

    const availableSubjects = useMemo(() => {
        if (selectedGradeIds.length === 0) return [];
        const first = subjectsByGrade[selectedGradeIds[0]] ?? [];
        return first.filter((subject) => selectedGradeIds.every((gradeId) =>
            (subjectsByGrade[gradeId] ?? []).some((candidate) => candidate.id === subject.id)
        ));
    }, [selectedGradeIds, subjectsByGrade]);

    useEffect(() => {
        if (subjectId && !availableSubjects.some((subject) => String(subject.id) === subjectId)) {
            setSubjectId("");
        }
    }, [availableSubjects, subjectId]);

    const groups = useMemo<AssignmentGroup[]>(() => {
        const map = new Map<string, AssignmentGroup>();
        for (const row of assignments) {
            const key = [row.academicYearId, row.facultyId, row.gradeId, row.subjectId].join(":");
            const group = map.get(key) ?? {
                key, facultyName: row.facultyName, academicYearName: row.academicYearName,
                gradeName: row.gradeName, subjectName: row.subjectName, subjectCode: row.subjectCode, rows: []
            };
            group.rows.push(row);
            map.set(key, group);
        }
        return [...map.values()].sort((a, b) =>
            a.facultyName.localeCompare(b.facultyName) || a.gradeName.localeCompare(b.gradeName) ||
            a.subjectName.localeCompare(b.subjectName));
    }, [assignments]);

    const toggleGrade = (id: number) => {
        setSelectedGradeIds((current) => current.includes(id)
            ? current.filter((value) => value !== id)
            : [...current, id]);
        setSectionIdsByGrade((current) => {
            const next = { ...current };
            if (selectedGradeIds.includes(id)) delete next[id];
            else next[id] = current[id] ?? [];
            return next;
        });
    };

    const toggleSection = (gradeId: number, sectionId: number) => {
        setSectionIdsByGrade((current) => {
            const selected = current[gradeId] ?? [];
            return {
                ...current,
                [gradeId]: selected.includes(sectionId)
                    ? selected.filter((id) => id !== sectionId)
                    : [...selected, sectionId],
            };
        });
    };

    const selectedSectionCount = Object.values(sectionIdsByGrade).reduce((total, ids) => total + ids.length, 0);
    const allSelectedGradesHaveSections = selectedGradeIds.length > 0 && selectedGradeIds.every((id) => (sectionIdsByGrade[id] ?? []).length > 0);

    const saveAssignment = async () => {
        const gradesWithSections = selectedGradeIds
            .map((id) => ({ gradeId: id, sectionIds: sectionIdsByGrade[id] ?? [] }))
            .filter((item) => item.sectionIds.length > 0);
        if (!yearId || !facultyId || !subjectId || gradesWithSections.length === 0 ||
            gradesWithSections.length !== selectedGradeIds.length) {
            toast.error("Select the academic year, Faculty, a subject, and at least one section for every selected Grade.");
            return;
        }
        setSaving(true);
        try {
            const createdRows: Assignment[] = [];
            for (const item of gradesWithSections) {
                const response = await api.post<Assignment[]>("/faculty-grade-assignments", {
                    academicYearId: Number(yearId), facultyId: Number(facultyId), gradeId: item.gradeId,
                    subjectId: Number(subjectId), sectionIds: item.sectionIds
                });
                createdRows.push(...response.data);
            }
            setAssignments((current) => [...current, ...createdRows]);
            setSelectedGradeIds([]);
            setSectionIdsByGrade({});
            setCreateOpen(false);
            toast.success("Grade and section assignments saved successfully.");
        } catch (error: any) {
            toast.error(error?.response?.data?.detail || error?.response?.data?.message || "Unable to save all selected Grade assignments. Please review the assignments and retry.");
            await loadAssignments();
        } finally {
            setSaving(false);
        }
    };

    const removeAssignment = async () => {
        if (!confirmRemove) return;
        setRemovingId(confirmRemove.id);
        try {
            await api.delete(`/faculty-grade-assignments/${confirmRemove.id}`);
            setAssignments((current) => current.filter((row) => row.id !== confirmRemove.id));
            toast.success("Section assignment removed.");
            setConfirmRemove(null);
        } catch (error: any) {
            toast.error(error?.response?.data?.detail || "Unable to remove this assignment.");
        } finally {
            setRemovingId(null);
        }
    };

    if (loading) {
        return <div className="flex min-h-56 items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white text-sm text-slate-500">
            <RefreshCw size={18} className="animate-spin text-brand" /> Loading grade assignments…
        </div>;
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-xl font-bold text-slate-900">Faculty Grade Assignments</h2>
                    <p className="mt-1 text-sm text-slate-500">Allocate a Faculty member to a Grade's subject and the sections they teach.</p>
                </div>
 
            </div>



            <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-lg font-bold text-slate-900">Existing Assignments</h3><p className="mt-1 text-sm text-slate-500">Assignments are grouped by Faculty, academic year, grade and subject.</p></div><button type="button" onClick={() => setCreateOpen(true)} className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-hover"><Plus size={16} /> Grade Assignment</button></div>
                {groups.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center"><Users size={28} className="mx-auto text-slate-300" /><p className="mt-3 font-semibold text-slate-800">No grade assignments yet</p><p className="mt-1 text-sm text-slate-500">Create an assignment to allocate a Faculty member to a subject and its sections.</p></div>
                : <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
                    <thead className="bg-brand-soft/60 text-xs uppercase tracking-wide text-brand"><tr><th className="px-4 py-3">Faculty</th><th className="px-4 py-3">Academic Year</th><th className="px-4 py-3">Grade</th><th className="px-4 py-3">Subject</th><th className="px-4 py-3">Sections</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">{groups.map((group) => <tr key={group.key} className="align-top hover:bg-slate-50/70">
                        <td className="px-4 py-4 font-semibold text-slate-800">{group.facultyName}</td><td className="px-4 py-4 text-slate-600">{group.academicYearName}</td><td className="px-4 py-4 text-slate-700">{group.gradeName}</td><td className="px-4 py-4"><p className="font-semibold text-slate-800">{group.subjectName}</p><p className="text-xs text-slate-500">{group.subjectCode}</p></td>
                        <td className="px-4 py-4"><div className="flex flex-wrap gap-1.5">{group.rows.map((row) => <span key={row.id} className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand">{row.sectionName}<button type="button" title={`Remove section ${row.sectionName}`} onClick={() => setConfirmRemove(row)} className="rounded-full p-0.5 transition hover:bg-white hover:text-red-600"><Trash2 size={12} /></button></span>)}</div></td>
                    </tr>)}</tbody>
                </table></div></div>}
            </section>

                        {createOpen && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4">
            <section role="dialog" aria-modal="true" aria-labelledby="create-grade-assignment-title" className="my-auto w-full max-w-4xl rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
                <div className="mb-5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand"><Plus size={19} /></div>
                        <div><h3 id="create-grade-assignment-title" className="font-semibold text-slate-900">Create Grade Assignment</h3><p className="text-xs text-slate-500">Choose sections separately for each selected Grade.</p></div>
                    </div>
                    <button type="button" onClick={() => setCreateOpen(false)} aria-label="Close form" className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100"><X size={18} /></button>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                    <label className="space-y-1.5 text-sm font-medium text-slate-700"><span className="flex items-center gap-2"><CalendarDays size={15} className="text-brand" />Academic Year</span>
                        <select value={yearId} onChange={(e) => setYearId(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15">
                            <option value="">Select academic year</option>{years.map((year) => <option key={year.id} value={year.id}>{year.name}{year.active ? " (Active)" : ""}</option>)}
                        </select>
                    </label>
                    <label className="space-y-1.5 text-sm font-medium text-slate-700"><span className="flex items-center gap-2"><Users size={15} className="text-brand" />Faculty</span>
                        <select value={facultyId} onChange={(e) => setFacultyId(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15">
                            <option value="">Select Faculty</option>{faculties.map((f) => <option key={f.id} value={f.id}>{f.fullName}</option>)}
                        </select>
                    </label>
                </div>
                <div className="mt-5">
                    <div className="mb-2 flex items-center justify-between gap-3">
                        <div><p className="text-sm font-semibold text-slate-800">Grade & Sections</p><p className="text-xs text-slate-500">Choose Grades and their teaching sections.</p></div>
                        <span className="shrink-0 text-xs font-medium text-brand">{selectedSectionCount} sections selected</span>
                    </div>
                    <button type="button" disabled={!yearId} onClick={() => setGradePickerOpen((open) => !open)}
                        className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-left text-sm font-medium text-slate-700 transition hover:border-brand/50 focus:outline-none focus:ring-2 focus:ring-brand/15 disabled:bg-slate-50 disabled:text-slate-400">
                        <span className="min-w-0 truncate">{selectedGradeIds.length ? grades.filter((grade) => selectedGradeIds.includes(grade.id)).map((grade) => grade.name).join(", ") : "Select Grades and Sections"}</span>
                        <span className="flex shrink-0 items-center gap-2 text-xs text-slate-500">{selectedGradeIds.length} Grades <ChevronDown size={16} className={gradePickerOpen ? "rotate-180 transition-transform" : "transition-transform"} /></span>
                    </button>
                    {gradePickerOpen && (
                        <div className="mt-2 max-h-64 space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                            {grades.length === 0 ? <p className="px-2 py-3 text-sm text-slate-500">No active Grades are configured for this academic year.</p>
                            : grades.map((grade) => {
                                const selected = selectedGradeIds.includes(grade.id);
                                const gradeSections = sectionsByGrade[grade.id] ?? [];
                                const selectedIds = sectionIdsByGrade[grade.id] ?? [];
                                return <div key={grade.id} className={selected ? "rounded-xl border border-brand/50 bg-brand-soft/30 p-3" : "rounded-xl border border-slate-200 bg-white p-3"}>
                                    <div className="flex flex-wrap items-center gap-3">
                                        <label className="inline-flex min-w-[125px] cursor-pointer items-center gap-2 text-sm font-semibold text-slate-800">
                                            <input type="checkbox" checked={selected} onChange={() => toggleGrade(grade.id)} className="accent-[var(--ev-primary)]" />
                                            <GraduationCap size={16} className="text-brand" />{grade.name}
                                        </label>
                                        <div className="flex flex-1 flex-wrap items-center gap-2">
                                            {gradeSections.length === 0 ? <span className="text-xs text-slate-400">No active sections</span>
                                            : gradeSections.map((section) => <label key={section.id} className={selectedIds.includes(section.id) ? "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-brand bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand" : "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-brand/40"}>
                                                <input type="checkbox" disabled={!selected} checked={selectedIds.includes(section.id)} onChange={() => toggleSection(grade.id, section.id)} className="accent-[var(--ev-primary)]" />Section {section.name}
                                            </label>)}
                                        </div>
                                    </div>
                                </div>;
                            })}
                        </div>
                    )}
                </div>
                <div className="mt-5">
                    <label className="space-y-1.5 text-sm font-medium text-slate-700"><span className="flex items-center gap-2"><BookOpen size={15} className="text-brand" />Subject (available across selected Grades)</span>
                        <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} disabled={!facultyId || selectedGradeIds.length === 0} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:bg-slate-50">
                            <option value="">Select Subject</option>{availableSubjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name} ({subject.code})</option>)}
                        </select>
                    </label>
                    {facultyId && selectedGradeIds.length > 0 && availableSubjects.length === 0 && <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">No common active subject is assigned to every selected Grade. Select Grades that share a subject, or create the required Grade–Subject assignments in Academic Management → Subject Creation.</p>}
                </div>
                <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setCreateOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50">Cancel</button><button type="button" onClick={() => void saveAssignment()} disabled={saving || !subjectId || !allSelectedGradesHaveSections}
                    className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50">
                    <Plus size={16} />{saving ? "Saving…" : "Save Assignments"}
                </button></div>
            </section>
        </div>}

            {confirmRemove && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
                <section role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-600"><Trash2 size={19} /></div>
                    <h3 className="mt-4 text-lg font-bold text-slate-900">Remove section assignment?</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-600">This removes {confirmRemove.facultyName}'s {confirmRemove.subjectName} assignment for {confirmRemove.gradeName}, Section {confirmRemove.sectionName}. The Faculty member will no longer see this section in My Subjects.</p>
                    <div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setConfirmRemove(null)} disabled={removingId !== null} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button><button type="button" onClick={() => void removeAssignment()} disabled={removingId !== null} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">{removingId ? "Removing…" : "Remove Assignment"}</button></div>
                </section>
            </div>}
        </div>
    );
}
