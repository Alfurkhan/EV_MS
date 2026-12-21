import { useEffect, useMemo, useState } from "react";
import { X, BookOpen, GraduationCap, Users } from "lucide-react";
import toast from "react-hot-toast";
import Button from "../../../components/ui/Button";
import { getFaculties, createSubject, getAllSubjects, type Faculty, type Subject, assignSubjectToGrade, assignFacultyToGradeSections } from "../services/subjectService";
import { getActiveAcademicYear, type AcademicYear } from "../../academic/services/academicYearService";
import { getGradesByAcademicYear, type Grade } from "../../academic/services/gradeService";
import { getSectionsByGrade, type Section } from "../../academic/services/sectionService";

type Props = { onClose: () => void; onCreated: () => void | Promise<void> };

const fieldClass = "mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-soft disabled:bg-slate-50 disabled:text-slate-400";

export default function AddSubjectModal({ onClose, onCreated }: Props) {
    const [name, setName] = useState("");
    const [code, setCode] = useState("");
    const [description, setDescription] = useState("");
    const [faculties, setFaculties] = useState<Faculty[]>([]);
    const [facultyId, setFacultyId] = useState("");
    const [academicYear, setAcademicYear] = useState<AcademicYear | null>(null);
    const [grades, setGrades] = useState<Grade[]>([]);
    const [gradeId, setGradeId] = useState("");
    const [sections, setSections] = useState<Section[]>([]);
    const [sectionIds, setSectionIds] = useState<number[]>([]);
    const [existingSubjects, setExistingSubjects] = useState<Subject[]>([]);
    const [loadingOptions, setLoadingOptions] = useState(true);
    const [loadingSections, setLoadingSections] = useState(false);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            setLoadingOptions(true);
            try {
                const [facultyData, yearData, subjectData] = await Promise.all([
                    getFaculties(), getActiveAcademicYear(), getAllSubjects()
                ]);
                const gradeData = await getGradesByAcademicYear(yearData.id);
                if (cancelled) return;
                setFaculties(facultyData);
                setAcademicYear(yearData);
                setExistingSubjects(subjectData);
                setGrades(gradeData.filter((grade) => grade.active));
            } catch (error: any) {
                if (!cancelled) toast.error(error?.response?.data?.message || "Unable to load subject assignment options.");
            } finally {
                if (!cancelled) setLoadingOptions(false);
            }
        };
        void load();
        return () => { cancelled = true; };
    }, []);

    useEffect(() => {
        if (!gradeId) { setSections([]); setSectionIds([]); return; }
        let cancelled = false;
        const load = async () => {
            setLoadingSections(true);
            setSectionIds([]);
            try {
                const data = await getSectionsByGrade(Number(gradeId));
                if (!cancelled) setSections(data.filter((section) => section.active));
            } catch (error: any) {
                if (!cancelled) toast.error(error?.response?.data?.message || "Unable to load sections for this grade.");
            } finally {
                if (!cancelled) setLoadingSections(false);
            }
        };
        void load();
        return () => { cancelled = true; };
    }, [gradeId]);

    const selectedGrade = useMemo(() => grades.find((grade) => String(grade.id) === gradeId), [grades, gradeId]);

    const handleSubmit = async () => {
        if (!name.trim() || !code.trim()) {
            toast.error("Subject name and subject code are required.");
            return;
        }
        const normalizedName = name.trim().toLowerCase();
        const normalizedCode = code.trim().toLowerCase();
        if (existingSubjects.some((subject) => subject.name.trim().toLowerCase() === normalizedName)) {
            toast.error("A subject with this name already exists. Assign the existing subject to the Grade instead.");
            return;
        }
        if (existingSubjects.some((subject) => subject.code.trim().toLowerCase() === normalizedCode)) {
            toast.error("This subject code is already in use.");
            return;
        }
        if (facultyId && (!gradeId || sectionIds.length === 0)) {
            toast.error("Select a Grade and at least one Section when assigning a Faculty member.");
            return;
        }
        if ((gradeId || facultyId) && !academicYear) {
            toast.error("An active academic year is required to create class assignments.");
            return;
        }

        setSaving(true);
        let createdSubject: Subject | null = null;
        try {
            createdSubject = await createSubject({
                name: name.trim(),
                code: code.trim(),
                description: description.trim() || undefined,
            });

            if (gradeId) {
                await assignSubjectToGrade(createdSubject.id, Number(gradeId));
            }
            if (facultyId && gradeId && sectionIds.length > 0 && academicYear) {
                await assignFacultyToGradeSections({
                    academicYearId: academicYear.id,
                    facultyId: Number(facultyId),
                    subjectId: createdSubject.id,
                    gradeAssignments: [{ gradeId: Number(gradeId), sectionIds }],
                });
            }

            await onCreated();
            toast.success(
                facultyId
                    ? `Subject created and assigned to ${selectedGrade?.name} and ${sectionIds.length} section(s) with the selected Faculty.`
                    : gradeId
                        ? `Subject created and assigned to ${selectedGrade?.name}.`
                        : "Subject created successfully."
            );
            onClose();
        } catch (error: any) {
            console.error("Subject creation/assignment failed:", error);
            const detail = error?.response?.data?.message || error?.response?.data?.errorCode;
            if (createdSubject) {
                toast.error(detail || "Subject was created, but its Grade/Faculty assignment could not be completed. Open Manage Subjects to finish the assignment.");
                await onCreated();
                onClose();
            } else {
                toast.error(detail || "Failed to create subject.");
            }
        } finally {
            setSaving(false);
        }
    };

    const toggleSection = (id: number) => setSectionIds((current) =>
        current.includes(id) ? current.filter((value) => value !== id) : [...current, id]
    );

    return (
        <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose(); }}>
            <section role="dialog" aria-modal="true" aria-labelledby="add-subject-title" className="my-auto flex max-h-[calc(100vh-2rem)] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
                <header className="flex shrink-0 items-center justify-between border-b border-slate-200 px-6 py-4">
                    <div><h2 id="add-subject-title" className="text-xl font-bold text-slate-900">Add Subject</h2><p className="mt-1 text-sm text-slate-500">Create a subject and assign it to a class and Faculty member.</p></div>
                    <button type="button" onClick={onClose} disabled={saving} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={19}/></button>
                </header>

                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-6">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <label className="block text-sm font-medium text-slate-700">Subject Name<input className={fieldClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Mathematics" disabled={saving}/></label>
                        <label className="block text-sm font-medium text-slate-700">Subject Code<input className={fieldClass} value={code} onChange={(event) => setCode(event.target.value)} placeholder="e.g. MAT101" disabled={saving}/></label>
                    </div>
                    <label className="block text-sm font-medium text-slate-700">Description<textarea className={fieldClass} rows={2} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Optional subject description" disabled={saving}/></label>

                    <div className="rounded-xl border border-slate-200 p-4">
                        <div className="mb-3 flex items-center gap-2"><BookOpen size={17} className="text-brand"/><h3 className="text-sm font-semibold text-slate-800">Class assignment</h3></div>
                        <p className="mb-3 text-xs text-slate-500">Academic year: {academicYear?.name || (loadingOptions ? "Loading…" : "Not configured")}</p>
                        <label className="block text-sm font-medium text-slate-700">Grade<select className={fieldClass} value={gradeId} onChange={(event) => setGradeId(event.target.value)} disabled={loadingOptions || saving}><option value="">Create without assigning a Grade</option>{grades.map((grade) => <option key={grade.id} value={grade.id}>{grade.name}</option>)}</select></label>
                        {gradeId && <div className="mt-4">
                            <div className="mb-2 flex items-center justify-between"><span className="text-sm font-medium text-slate-700">Sections</span><span className="text-xs text-slate-500">{sectionIds.length} selected</span></div>
                            {loadingSections ? <p className="text-sm text-slate-400">Loading sections…</p> : sections.length === 0 ? <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">No active sections exist for this Grade.</p> : <div className="grid grid-cols-2 gap-2">{sections.map((section) => <label key={section.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-100 px-3 py-2 text-sm text-slate-700 hover:border-brand/30"><input type="checkbox" checked={sectionIds.includes(section.id)} onChange={() => toggleSection(section.id)} disabled={saving}/>{section.name}</label>)}</div>}
                        </div>}
                    </div>

                    <div className="rounded-xl border border-slate-200 p-4">
                        <div className="mb-3 flex items-center gap-2"><GraduationCap size={17} className="text-brand"/><h3 className="text-sm font-semibold text-slate-800">Faculty assignment</h3></div>
                        <label className="block text-sm font-medium text-slate-700">Assign Faculty (optional)<select className={fieldClass} value={facultyId} onChange={(event) => setFacultyId(event.target.value)} disabled={loadingOptions || saving}><option value="">No Faculty assigned</option>{faculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.fullName} — {faculty.email}</option>)}</select></label>
                        {facultyId && <p className="mt-2 flex items-start gap-2 text-xs text-slate-500"><Users size={14} className="mt-0.5 shrink-0"/>The selected Faculty member will be assigned to the chosen Grade and Sections for the active academic year.</p>}
                    </div>
                    <p className="text-xs text-slate-500">To assign a Faculty member, select a Grade and at least one Section. Timetable scheduling remains a separate step.</p>
                </div>

                <footer className="flex shrink-0 justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
                    <button type="button" onClick={onClose} disabled={saving} className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-white">Cancel</button>
                    <Button type="button" loading={saving} loadingText="Creating…" onClick={() => void handleSubmit()} disabled={saving || loadingOptions || loadingSections}>Create Subject</Button>
                </footer>
            </section>
        </div>
    );
}
