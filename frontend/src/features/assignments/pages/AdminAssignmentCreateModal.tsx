import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { BookOpen, CalendarClock, Paperclip, Send, Save, Users, X } from "lucide-react";
import { getAcademicYears, type AcademicYear } from "../../academic/services/academicYearService";
import { getGradesByAcademicYear, type Grade } from "../../academic/services/gradeService";
import { getSectionsByGrade, type Section } from "../../academic/services/sectionService";
import { getAllSubjects, getFaculties, type Faculty, type Subject } from "../../courses/services/subjectService";
import { getTimetablesByFaculty } from "../../timetable/services/timetableService";
import type { Timetable } from "../../timetable/types/timetable";
import { createAdminAssignmentForFaculty, publishAdminAssignment, uploadAdminAssignmentAttachment } from "../services/assignmentService";
import type { AssignmentRequest } from "../types/assignment";

const field = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft disabled:bg-slate-50 disabled:text-slate-400";
const label = "block text-sm font-medium text-slate-700";
const emptyForm: AssignmentRequest = { title: "", instructions: "", academicYearId: 0, gradeId: 0, sectionId: 0, subjectId: 0, dueAt: "" };

export default function AdminAssignmentCreateModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
    const [faculty, setFaculty] = useState<Faculty[]>([]);
    const [years, setYears] = useState<AcademicYear[]>([]);
    const [subjects, setSubjects] = useState<Subject[]>([]);
    const [grades, setGrades] = useState<Grade[]>([]);
    const [sections, setSections] = useState<Section[]>([]);
    const [approvedSchedules, setApprovedSchedules] = useState<Timetable[]>([]);
    const [facultyId, setFacultyId] = useState(0);
    const [form, setForm] = useState<AssignmentRequest>(emptyForm);
    const [file, setFile] = useState<File | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        Promise.all([getFaculties(), getAcademicYears(), getAllSubjects()])
            .then(([f, y, s]) => {
                setFaculty(f);
                setYears(y.filter((year) => year.active));
                setSubjects(s.filter((subject) => subject.active));
            })
            .catch((error: any) => toast.error(error?.response?.data?.message ?? "Could not load faculty and academic data."))
            .finally(() => setLoading(false));
    }, []);

    const yearSchedules = useMemo(() => approvedSchedules.filter((row) => row.academicYearId === form.academicYearId), [approvedSchedules, form.academicYearId]);
    const gradeSchedules = useMemo(() => yearSchedules.filter((row) => row.gradeId === form.gradeId), [yearSchedules, form.gradeId]);
    const availableSubjects = useMemo(() => subjects.filter((subject) => gradeSchedules.some((row) => row.sectionId === form.sectionId && row.subjectId === subject.id)), [subjects, gradeSchedules, form.sectionId]);

    const chooseFaculty = async (id: number) => {
        setFacultyId(id);
        setForm(emptyForm);
        setGrades([]);
        setSections([]);
        setApprovedSchedules([]);
        setFile(null);
        if (!id) return;
        try {
            const schedule = await getTimetablesByFaculty(id);
            setApprovedSchedules(schedule.filter((row) => row.active && row.status === "APPROVED"));
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not load this faculty member's approved timetable.");
        }
    };

    const chooseYear = async (id: number) => {
        setForm((old) => ({ ...old, academicYearId: id, gradeId: 0, sectionId: 0, subjectId: 0 }));
        setSections([]);
        setGrades([]);
        if (!id) return;
        try {
            const allowed = [...new Set(approvedSchedules.filter((row) => row.academicYearId === id).map((row) => row.gradeId))];
            setGrades((await getGradesByAcademicYear(id)).filter((grade) => grade.active && allowed.includes(grade.id)));
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not load grades.");
        }
    };

    const chooseGrade = async (id: number) => {
        setForm((old) => ({ ...old, gradeId: id, sectionId: 0, subjectId: 0 }));
        setSections([]);
        if (!id) return;
        try {
            const allowed = [...new Set(approvedSchedules.filter((row) => row.academicYearId === form.academicYearId && row.gradeId === id).map((row) => row.sectionId))];
            setSections((await getSectionsByGrade(id)).filter((section) => section.active && allowed.includes(section.id)));
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not load sections.");
        }
    };

    const submit = async (publish: boolean) => {
        if (!facultyId || !form.academicYearId || !form.gradeId || !form.sectionId || !form.subjectId || !form.title.trim() || !form.instructions.trim() || !form.dueAt) {
            toast.error("Complete all required fields before continuing.");
            return;
        }
        if (Number.isNaN(new Date(form.dueAt).getTime())) {
            toast.error("Choose a valid due date and time.");
            return;
        }
        if (file && file.size > 25 * 1024 * 1024) {
            toast.error("The attachment must be 25 MB or smaller.");
            return;
        }
        setSaving(true);
        let draftCreated = false;
        try {
            const assignment = await createAdminAssignmentForFaculty(facultyId, form);
            draftCreated = true;
            if (file) await uploadAdminAssignmentAttachment(assignment.id, file);
            if (publish) await publishAdminAssignment(assignment.id);
            toast.success(publish ? "Assignment created and published for the selected faculty." : "Assignment draft created for the selected faculty.");
            onCreated();
            onClose();
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? (draftCreated ? "The assignment draft was created, but a later step failed. Check the faculty's drafts." : "Could not create the assignment for this faculty."));
            if (draftCreated) {
                onCreated();
                onClose();
            }
        } finally {
            setSaving(false);
        }
    };

    const selectedFaculty = faculty.find((item) => item.id === facultyId);

    return <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose(); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="admin-assignment-title" className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:px-6">
                <div><span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand"><Users size={13}/> Admin authoring</span><h2 id="admin-assignment-title" className="mt-2 text-xl font-bold text-slate-900">Create assignment for faculty</h2><p className="mt-1 text-sm text-slate-500">Create an assignment on behalf of the selected faculty member.</p></div>
                <button type="button" onClick={onClose} disabled={saving} aria-label="Close form" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-40"><X size={18}/></button>
            </header>
            {loading ? <div className="p-12 text-center text-sm text-slate-500">Loading faculty and academic data…</div> : <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
                <section className="rounded-xl border border-slate-200 p-4">
                    <h3 className="mb-3 flex items-center gap-2 font-semibold text-slate-800"><BookOpen size={17} className="text-brand"/> Faculty and teaching assignment</h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <label className={label}>Faculty<select className={field} value={facultyId || ""} onChange={(event) => void chooseFaculty(Number(event.target.value))}><option value="">Select faculty</option>{faculty.map((item) => <option key={item.id} value={item.id}>{item.fullName} · {item.email}</option>)}</select></label>
                        <label className={label}>Academic year<select className={field} value={form.academicYearId || ""} disabled={!facultyId} onChange={(event) => void chooseYear(Number(event.target.value))}><option value="">Select academic year</option>{years.filter((year) => approvedSchedules.some((row) => row.academicYearId === year.id)).map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}</select></label>
                        <label className={label}>Grade<select className={field} value={form.gradeId || ""} disabled={!form.academicYearId} onChange={(event) => void chooseGrade(Number(event.target.value))}><option value="">Select grade</option>{grades.map((grade) => <option key={grade.id} value={grade.id}>{grade.name}</option>)}</select></label>
                        <label className={label}>Section<select className={field} value={form.sectionId || ""} disabled={!form.gradeId} onChange={(event) => setForm((old) => ({ ...old, sectionId: Number(event.target.value), subjectId: 0 }))}><option value="">Select section</option>{sections.map((section) => <option key={section.id} value={section.id}>{section.name}</option>)}</select></label>
                        <label className={label+" sm:col-span-2"}>Subject<select className={field} value={form.subjectId || ""} disabled={!form.sectionId} onChange={(event) => setForm((old) => ({ ...old, subjectId: Number(event.target.value) }))}><option value="">Select approved assigned subject</option>{availableSubjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name} ({subject.code})</option>)}</select></label>
                    </div>
                    <p className="mt-2 text-xs text-slate-500">Only classes and subjects covered by this faculty member's approved timetable are available.</p>
                </section>
                <section className="space-y-3 rounded-xl border border-slate-200 p-4">
                    <h3 className="font-semibold text-slate-800">Assignment details</h3>
                    <label className={label}>Title<input className={field} value={form.title} onChange={(event) => setForm((old) => ({ ...old, title: event.target.value }))} maxLength={200} placeholder="e.g. Chapter 4 exercises"/></label>
                    <label className={label}>Instructions<textarea className={field} rows={4} value={form.instructions} onChange={(event) => setForm((old) => ({ ...old, instructions: event.target.value }))} maxLength={20000} placeholder="Provide instructions for students…"/></label>
                    <label className={label}>Due date and time<input type="datetime-local" className={field} value={form.dueAt} onChange={(event) => setForm((old) => ({ ...old, dueAt: event.target.value }))}/></label>
                    <div className="rounded-lg border border-dashed border-slate-300 p-3"><label className={label+" flex items-center gap-2"}><Paperclip size={15}/> Attachment (optional)<input type="file" className="mt-2 block w-full text-sm font-normal text-slate-500 file:mr-3 file:rounded-md file:border-0 file:bg-brand-soft file:px-3 file:py-2 file:text-xs file:font-semibold file:text-brand" onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></label>{file&&<p className="mt-2 text-xs text-slate-500">{file.name} · {(file.size/1024/1024).toFixed(2)} MB</p>}<p className="mt-1 text-xs text-slate-400">Maximum 25 MB.</p></div>
                </section>
                {selectedFaculty&&<p className="text-xs text-slate-500">The assignment will be recorded under <strong>{selectedFaculty.fullName}</strong>. If published, enrolled students will receive the assignment and notifications.</p>}
            </div>}
            {!loading&&<footer className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-5 py-4"><button type="button" disabled={saving} onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">Cancel</button><button type="button" disabled={saving} onClick={() => void submit(false)} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"><Save size={15}/>{saving?"Saving…":"Save draft"}</button><button type="button" disabled={saving} onClick={() => void submit(true)} className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Send size={15}/>{saving?"Creating…":"Create & publish"}</button></footer>}
        </section>
    </div>;
}
