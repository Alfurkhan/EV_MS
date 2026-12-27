import { useEffect, useMemo, useState } from "react";
import {
    BookOpen, CalendarDays, ChevronDown, Eye, Filter, GraduationCap,
    MoreVertical, Pencil, Plus, RefreshCw, Search, Trash2, Users, X
} from "lucide-react";
import toast from "react-hot-toast";

import { getAcademicYears, type AcademicYear } from "../../academic/services/academicYearService";
import { getGradesByAcademicYear, type Grade } from "../../academic/services/gradeService";
import { getSectionsByGrade, type Section } from "../../academic/services/sectionService";
import { getSubjectsForGrade, type Subject as GradeSubject } from "../../academic/services/subjectService";
import { getFaculties, type Faculty } from "../../courses/services/subjectService";
import api from "../../../api/axios";
import UserAvatar from "../../../components/common/UserAvatar";
import type { Faculty as FacultyDirectoryProfile } from "../types/faculty";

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
    academicYearId: number;
    facultyId: number;
    facultyName: string;
    facultyEmail: string;
    gradeId: number;
    academicYearName: string;
    gradeName: string;
    subjectId: number;
    subjectName: string;
    subjectCode: string;
    rows: Assignment[];
};

const formatSections = (names: string[]) => names.length > 2 ? `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}` : names.join(", ");

export default function GradeAssignmentsTab({ refreshKey = 0, facultyProfiles = [] }: { refreshKey?: number; facultyProfiles?: FacultyDirectoryProfile[] }) {
    const facultyProfileById = useMemo(() => new Map(facultyProfiles.map((faculty) => [faculty.id, faculty])), [facultyProfiles]);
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
    const [createOpen, setCreateOpen] = useState(false);
    const [gradePickerOpen, setGradePickerOpen] = useState(false);
    const [menuKey, setMenuKey] = useState<string | null>(null);
    const [viewGroup, setViewGroup] = useState<AssignmentGroup | null>(null);
    const [editGroup, setEditGroup] = useState<AssignmentGroup | null>(null);
    const [deleteGroup, setDeleteGroup] = useState<AssignmentGroup | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [search, setSearch] = useState("");
    const [filterYearId, setFilterYearId] = useState("ALL");
    const [filterFacultyId, setFilterFacultyId] = useState("ALL");
    const [filterGradeId, setFilterGradeId] = useState("ALL");
    const [filtersOpen, setFiltersOpen] = useState(false);
    const hasActiveFilters = search.trim().length > 0 || filterYearId !== "ALL" || filterFacultyId !== "ALL" || filterGradeId !== "ALL";
    const clearFilters = () => { setSearch(""); setFilterYearId("ALL"); setFilterFacultyId("ALL"); setFilterGradeId("ALL"); };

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
        } catch (error: any) {
            console.error(error);
            toast.error(error?.response?.data?.message || "Unable to load grade assignment data.");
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
            setGrades([]); setSectionsByGrade({}); setSubjectsByGrade({});
            setSelectedGradeIds([]); setSectionIdsByGrade({}); setSubjectId(""); setGradePickerOpen(false);
            return;
        }
        let cancelled = false;
        const loadGradeOptions = async () => {
            try {
                const gradeRows = (await getGradesByAcademicYear(Number(yearId))).filter((row) => row.active);
                const details = await Promise.all(gradeRows.map(async (grade) => {
                    const [subjectRows, sectionRows] = await Promise.all([getSubjectsForGrade(grade.id), getSectionsByGrade(grade.id)]);
                    return { gradeId: grade.id, subjects: subjectRows.filter((row) => row.active), sections: sectionRows.filter((row) => row.active) };
                }));
                if (cancelled) return;
                setGrades(gradeRows);
                setSubjectsByGrade(Object.fromEntries(details.map((item) => [item.gradeId, item.subjects])));
                setSectionsByGrade(Object.fromEntries(details.map((item) => [item.gradeId, item.sections])));
                if (editGroup && editGroup.academicYearId === Number(yearId)) {
                    setSelectedGradeIds([editGroup.gradeId]);
                    setSectionIdsByGrade({ [editGroup.gradeId]: editGroup.rows.map((row) => row.sectionId) });
                    setSubjectId(String(editGroup.subjectId));
                } else {
                    setSelectedGradeIds([]); setSectionIdsByGrade({}); setSubjectId("");
                }
                setGradePickerOpen(false);
            } catch (error: any) {
                if (!cancelled) {
                    console.error(error);
                    toast.error(error?.response?.data?.message || "Unable to load Grades, subjects or sections for this academic year.");
                }
            }
        };
        void loadGradeOptions();
        return () => { cancelled = true; };
    }, [yearId, editGroup]);

    const availableSubjects = useMemo(() => {
        if (selectedGradeIds.length === 0) return [];
        const first = subjectsByGrade[selectedGradeIds[0]] ?? [];
        return first.filter((subject) => selectedGradeIds.every((gradeId) =>
            (subjectsByGrade[gradeId] ?? []).some((candidate) => candidate.id === subject.id)
        ));
    }, [selectedGradeIds, subjectsByGrade]);

    useEffect(() => {
        if (subjectId && !availableSubjects.some((subject) => String(subject.id) === subjectId)) setSubjectId("");
    }, [availableSubjects, subjectId]);

    const groups = useMemo<AssignmentGroup[]>(() => {
        const map = new Map<string, AssignmentGroup>();
        for (const row of assignments) {
            const key = [row.academicYearId, row.facultyId, row.gradeId, row.subjectId].join(":");
            const group = map.get(key) ?? {
                key, academicYearId: row.academicYearId, facultyId: row.facultyId, facultyName: row.facultyName,
                facultyEmail: row.facultyEmail, academicYearName: row.academicYearName, gradeId: row.gradeId,
                gradeName: row.gradeName, subjectId: row.subjectId, subjectName: row.subjectName,
                subjectCode: row.subjectCode, rows: []
            };
            group.rows.push(row);
            map.set(key, group);
        }
        return [...map.values()].sort((a, b) =>
            a.facultyName.localeCompare(b.facultyName) || a.gradeName.localeCompare(b.gradeName) || a.subjectName.localeCompare(b.subjectName));
    }, [assignments]);

    const filteredGroups = useMemo(() => {
        const term = search.trim().toLowerCase();
        return groups.filter((group) => {
            const matchesTerm = !term || [group.facultyName, group.facultyEmail, group.academicYearName,
                group.gradeName, group.subjectName, group.subjectCode, ...group.rows.map((row) => row.sectionName)]
                .some((value) => value.toLowerCase().includes(term));
            return matchesTerm &&
                (filterYearId === "ALL" || String(group.academicYearId) === filterYearId) &&
                (filterFacultyId === "ALL" || String(group.facultyId) === filterFacultyId) &&
                (filterGradeId === "ALL" || String(group.gradeId) === filterGradeId);
        });
    }, [groups, search, filterYearId, filterFacultyId, filterGradeId]);

    const openCreate = () => {
        setEditGroup(null);
        setYearId(String(years.find((year) => year.active)?.id ?? ""));
        setFacultyId("");
        setSelectedGradeIds([]);
        setSectionIdsByGrade({});
        setSubjectId("");
        setGradePickerOpen(false);
        setCreateOpen(true);
    };

    const openEdit = (group: AssignmentGroup) => {
        setEditGroup(group);
        setYearId(String(group.academicYearId));
        setFacultyId(String(group.facultyId));
        setSelectedGradeIds([group.gradeId]);
        setSectionIdsByGrade({ [group.gradeId]: group.rows.map((row) => row.sectionId) });
        setSubjectId(String(group.subjectId));
        setGradePickerOpen(true);
        setMenuKey(null);
        setCreateOpen(true);
    };

    const closeForm = () => {
        setCreateOpen(false);
        setEditGroup(null);
        setGradePickerOpen(false);
    };

    const toggleGrade = (id: number) => {
        if (editGroup) {
            setSelectedGradeIds([id]);
            setSectionIdsByGrade((current) => ({ [id]: id === editGroup.gradeId ? current[id] ?? editGroup.rows.map((row) => row.sectionId) : [] }));
            setSubjectId("");
            return;
        }
        setSelectedGradeIds((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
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
            return { ...current, [gradeId]: selected.includes(sectionId) ? selected.filter((id) => id !== sectionId) : [...selected, sectionId] };
        });
    };

    const selectedSectionCount = Object.values(sectionIdsByGrade).reduce((total, ids) => total + ids.length, 0);
    const allSelectedGradesHaveSections = selectedGradeIds.length > 0 &&
        selectedGradeIds.every((id) => (sectionIdsByGrade[id] ?? []).length > 0);

    const saveAssignment = async () => {
        const gradeAssignments = selectedGradeIds.map((id) => ({ gradeId: id, sectionIds: sectionIdsByGrade[id] ?? [] }));
        if (!yearId || !facultyId || !subjectId || gradeAssignments.length === 0 || !allSelectedGradesHaveSections) {
            toast.error("Select the academic year, Faculty, a subject, and at least one section for every selected Grade.");
            return;
        }
        setSaving(true);
        try {
            if (editGroup) {
                if (gradeAssignments.length !== 1) throw new Error("Edit one Grade assignment group at a time.");
                const selected = gradeAssignments[0];
                const response = await api.put<Assignment[]>("/faculty-grade-assignments/group", {
                    sourceAcademicYearId: editGroup.academicYearId,
                    sourceFacultyId: editGroup.facultyId,
                    sourceGradeId: editGroup.gradeId,
                    sourceSubjectId: editGroup.subjectId,
                    academicYearId: Number(yearId),
                    facultyId: Number(facultyId),
                    gradeId: selected.gradeId,
                    subjectId: Number(subjectId),
                    sectionIds: selected.sectionIds
                });
                setAssignments((current) => [
                    ...current.filter((row) => !(row.academicYearId === editGroup.academicYearId && row.facultyId === editGroup.facultyId && row.gradeId === editGroup.gradeId && row.subjectId === editGroup.subjectId)),
                    ...response.data
                ]);
                toast.success("Grade assignment updated successfully.");
            } else {
                const response = await api.post<Assignment[]>("/faculty-grade-assignments/batch", {
                    academicYearId: Number(yearId), facultyId: Number(facultyId), subjectId: Number(subjectId), gradeAssignments
                });
                setAssignments((current) => [...current, ...response.data]);
                toast.success("Grade and section assignments saved successfully.");
            }
            closeForm();
        } catch (error: any) {
            console.error(error);
            toast.error(error?.response?.data?.detail || error?.response?.data?.message || error?.message || "Unable to save the selected Grade assignments.");
            await loadAssignments();
        } finally {
            setSaving(false);
        }
    };

    const removeGroup = async () => {
        if (!deleteGroup) return;
        setDeleting(true);
        try {
            const params = new URLSearchParams({
                academicYearId: String(deleteGroup.academicYearId),
                facultyId: String(deleteGroup.facultyId),
                gradeId: String(deleteGroup.gradeId),
                subjectId: String(deleteGroup.subjectId)
            });
            await api.delete(`/faculty-grade-assignments/group?${params.toString()}`);
            setAssignments((current) => current.filter((row) =>
                !(row.academicYearId === deleteGroup.academicYearId && row.facultyId === deleteGroup.facultyId &&
                  row.gradeId === deleteGroup.gradeId && row.subjectId === deleteGroup.subjectId)));
            toast.success("Grade assignment deleted successfully.");
            setDeleteGroup(null);
        } catch (error: any) {
            toast.error(error?.response?.data?.detail || error?.response?.data?.message || "Unable to delete this assignment.");
        } finally {
            setDeleting(false);
        }
    };

    if (loading) return <div className="flex min-h-56 items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white text-sm text-slate-500"><RefreshCw size={18} className="animate-spin text-brand" /> Loading grade assignments…</div>;

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-xl font-bold text-slate-900">Faculty Grade Assignments</h2>
                    <p className="mt-1 text-sm text-slate-500">Allocate Faculty members to the Grades, subjects and sections they teach.</p>
                </div>
                <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-hover"><Plus size={16} /> Grade Assignment</button>
            </div>

            <div className="flex justify-end">
                <button type="button" onClick={() => setFiltersOpen((open) => !open)} aria-expanded={filtersOpen}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50">
                    <Filter size={16} /> Filters <ChevronDown size={15} className={filtersOpen ? "rotate-180 transition-transform" : "transition-transform"} />
                </button>
            </div>
            {filtersOpen && <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-4">
                <label className="relative block md:col-span-2">
                    <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search faculty, subject, grade or section…" className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-700 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15" />
                </label>
                <select value={filterYearId} onChange={(event) => setFilterYearId(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-brand"><option value="ALL">All academic years</option>{years.map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}</select>
                <select value={filterFacultyId} onChange={(event) => setFilterFacultyId(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-brand"><option value="ALL">All Faculty</option>{faculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.fullName}</option>)}</select>
                <select value={filterGradeId} onChange={(event) => setFilterGradeId(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-brand"><option value="ALL">All Grades</option>{[...new Map(groups.map((group) => [group.gradeId, group.gradeName])).entries()].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
                {hasActiveFilters && <div className="flex items-end md:col-span-4"><button type="button" onClick={clearFilters} className="inline-flex items-center gap-1.5 text-sm font-medium text-brand transition hover:text-brand-hover"><X size={15} /> Clear Filters</button></div>}
            </div>}

            {filteredGroups.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
                    <Users size={28} className="mx-auto text-slate-300" />
                    <p className="mt-3 font-semibold text-slate-800">{groups.length ? "No matching assignments" : "No grade assignments yet"}</p>
                    <p className="mt-1 text-sm text-slate-500">{groups.length ? "Try changing your search or filters." : "Create an assignment to allocate a Faculty member to a subject and its sections."}</p>
                </div>
            ) : (
                <div className="overflow-visible rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="overflow-x-auto rounded-2xl">
                        <table className="w-full min-w-[900px] text-left text-sm">
                            <thead className="border-b border-slate-200 bg-brand-soft/60 text-xs uppercase tracking-wide text-brand">
                                <tr><th className="px-4 py-3">Faculty</th><th className="px-4 py-3">Academic Year</th><th className="px-4 py-3">Grade</th><th className="px-4 py-3">Subject</th><th className="px-4 py-3">Sections</th><th className="px-4 py-3 text-right">Actions</th></tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {filteredGroups.map((group) => (
                                    <tr key={group.key} className="align-middle hover:bg-slate-50/70">
                                        <td className="px-4 py-4">
                                            <div className="flex items-center gap-3">
                                                <UserAvatar name={group.facultyName} imageUrl={facultyProfileById.get(group.facultyId)?.profileImageUrl} className="h-10 w-10" />
                                                <div className="min-w-0"><p className="font-semibold text-slate-800">{group.facultyName}</p><p className="max-w-[190px] truncate text-xs text-slate-400">{group.facultyEmail}</p></div>
                                            </div>
                                        </td>
                                        <td className="whitespace-nowrap px-4 py-4 text-slate-600">{group.academicYearName}</td>
                                        <td className="whitespace-nowrap px-4 py-4 text-slate-700">{group.gradeName}</td>
                                        <td className="px-4 py-4"><p className="font-semibold text-slate-800">{group.subjectName}</p><p className="text-xs text-slate-500">{group.subjectCode}</p></td>
                                        <td className="px-4 py-4"><span className="text-sm text-slate-700">{formatSections(group.rows.map((row) => row.sectionName).sort((a, b) => a.localeCompare(b)))}</span></td>
                                        <td className="px-4 py-4 text-right">
                                            <div className="relative inline-block">
                                                <button type="button" aria-label={`Actions for ${group.facultyName}, ${group.subjectName}, ${group.gradeName}`} aria-expanded={menuKey === group.key} onClick={() => setMenuKey((current) => current === group.key ? null : group.key)} className="rounded-lg px-3 py-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"><MoreVertical size={19} /></button>
                                                {menuKey === group.key && <div className="absolute right-0 top-full z-30 mt-1 w-48 rounded-xl border border-slate-200 bg-white py-1.5 text-left shadow-xl">
                                                    <button type="button" onClick={() => { setViewGroup(group); setMenuKey(null); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-sm text-slate-700 transition hover:bg-slate-50"><Eye size={16} className="text-slate-400" />View Assignment</button>
                                                    <button type="button" onClick={() => openEdit(group)} className="flex w-full items-center gap-3 px-4 py-2.5 text-sm text-slate-700 transition hover:bg-slate-50"><Pencil size={16} className="text-slate-400" />Edit Assignment</button>
                                                    <div className="my-1 border-t border-slate-100" />
                                                    <button type="button" onClick={() => { setDeleteGroup(group); setMenuKey(null); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-sm text-red-600 transition hover:bg-red-50"><Trash2 size={16} />Delete</button>
                                                </div>}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {createOpen && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4">
                <section role="dialog" aria-modal="true" aria-labelledby="create-grade-assignment-title" className="my-auto w-full max-w-4xl rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
                    <div className="mb-5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand"><Plus size={19} /></div><div><h3 id="create-grade-assignment-title" className="font-semibold text-slate-900">{editGroup ? "Edit Grade Assignment" : "Create Grade Assignment"}</h3><p className="text-xs text-slate-500">Choose sections separately for each selected Grade.</p></div></div>
                        <button type="button" onClick={closeForm} disabled={saving} aria-label="Close form" className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 disabled:opacity-50"><X size={18} /></button>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                        <label className="space-y-1.5 text-sm font-medium text-slate-700"><span className="flex items-center gap-2"><CalendarDays size={15} className="text-brand" />Academic Year</span>
                            <select value={yearId} onChange={(event) => setYearId(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"><option value="">Select academic year</option>{years.map((year) => <option key={year.id} value={year.id}>{year.name}{year.active ? " (Active)" : ""}</option>)}</select>
                        </label>
                        <label className="space-y-1.5 text-sm font-medium text-slate-700"><span className="flex items-center gap-2"><Users size={15} className="text-brand" />Faculty</span>
                            <select value={facultyId} onChange={(event) => setFacultyId(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"><option value="">Select Faculty</option>{faculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.fullName}</option>)}</select>
                        </label>
                    </div>
                    <div className="mt-5">
                        <div className="mb-2 flex items-center justify-between gap-3"><div><p className="text-sm font-semibold text-slate-800">Grade & Sections</p><p className="text-xs text-slate-500">Choose Grades and their teaching sections.</p></div><span className="shrink-0 text-xs font-medium text-brand">{selectedSectionCount} sections selected</span></div>
                        <button type="button" disabled={!yearId} onClick={() => setGradePickerOpen((open) => !open)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-left text-sm font-medium text-slate-700 transition hover:border-brand/50 focus:outline-none focus:ring-2 focus:ring-brand/15 disabled:bg-slate-50 disabled:text-slate-400">
                            <span className="min-w-0 truncate">{selectedGradeIds.length ? grades.filter((grade) => selectedGradeIds.includes(grade.id)).map((grade) => grade.name).join(", ") : "Select Grades and Sections"}</span><span className="flex shrink-0 items-center gap-2 text-xs text-slate-500">{selectedGradeIds.length} Grades <ChevronDown size={16} className={gradePickerOpen ? "rotate-180 transition-transform" : "transition-transform"} /></span>
                        </button>
                        {gradePickerOpen && <div className="mt-2 max-h-64 space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                            {grades.length === 0 ? <p className="px-2 py-3 text-sm text-slate-500">No active Grades are configured for this academic year.</p> : grades.map((grade) => {
                                const selected = selectedGradeIds.includes(grade.id);
                                const gradeSections = sectionsByGrade[grade.id] ?? [];
                                const selectedIds = sectionIdsByGrade[grade.id] ?? [];
                                return <div key={grade.id} className={selected ? "rounded-xl border border-brand/50 bg-brand-soft/30 p-3" : "rounded-xl border border-slate-200 bg-white p-3"}>
                                    <div className="flex flex-wrap items-center gap-3">
                                        <label className="inline-flex min-w-[125px] cursor-pointer items-center gap-2 text-sm font-semibold text-slate-800"><input type="checkbox" checked={selected} onChange={() => toggleGrade(grade.id)} className="accent-[var(--ev-primary)]" /><GraduationCap size={16} className="text-brand" />{grade.name}</label>
                                        <div className="flex flex-1 flex-wrap items-center gap-2">
                                            {gradeSections.length === 0 ? <span className="text-xs text-slate-400">No active sections</span> : gradeSections.map((section) => <label key={section.id} className={selectedIds.includes(section.id) ? "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-brand bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand" : "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-brand/40"}>
                                                <input type="checkbox" disabled={!selected} checked={selectedIds.includes(section.id)} onChange={() => toggleSection(grade.id, section.id)} className="accent-[var(--ev-primary)]" />Section {section.name}
                                            </label>)}
                                        </div>
                                    </div>
                                </div>;
                            })}
                        </div>}
                    </div>
                    <div className="mt-5">
                        <label className="space-y-1.5 text-sm font-medium text-slate-700"><span className="flex items-center gap-2"><BookOpen size={15} className="text-brand" />Subject (available across selected Grades)</span>
                            <select value={subjectId} onChange={(event) => setSubjectId(event.target.value)} disabled={!facultyId || selectedGradeIds.length === 0} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:bg-slate-50"><option value="">Select Subject</option>{availableSubjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name} ({subject.code})</option>)}</select>
                        </label>
                        {facultyId && selectedGradeIds.length > 0 && availableSubjects.length === 0 && <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">No common active subject is assigned to every selected Grade. Assign the subject to each selected Grade in Academic Management → Subject Creation first.</p>}
                    </div>
                    <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={closeForm} disabled={saving} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50">Cancel</button><button type="button" onClick={() => void saveAssignment()} disabled={saving || !subjectId || !allSelectedGradesHaveSections} className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"><Plus size={16} />{saving ? "Saving…" : editGroup ? "Save Changes" : "Save Assignments"}</button></div>
                </section>
            </div>}

            {viewGroup && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4">
                <section role="dialog" aria-modal="true" className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
                    <div className="flex items-start justify-between"><div><h3 className="text-lg font-semibold text-slate-900">View Grade Assignment</h3><p className="mt-1 text-sm text-slate-500">Teaching allocation details</p></div><button type="button" onClick={() => setViewGroup(null)} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button></div>
                    <div className="mt-5 flex items-center gap-4 rounded-2xl bg-slate-50 p-5">
                        <UserAvatar name={viewGroup.facultyName} imageUrl={facultyProfileById.get(viewGroup.facultyId)?.profileImageUrl} className="h-16 w-16 text-lg" />
                        <div className="min-w-0"><p className="text-xs font-medium uppercase tracking-wide text-slate-400">Faculty</p><h4 className="mt-1 text-xl font-semibold text-slate-900">{viewGroup.facultyName}</h4><p className="mt-0.5 text-sm text-slate-500">{viewGroup.facultyEmail}</p></div>
                    </div>
                    <dl className="mt-5 grid grid-cols-2 gap-4 text-sm"><div><dt className="text-slate-500">Academic Year</dt><dd className="mt-1 font-semibold text-slate-800">{viewGroup.academicYearName}</dd></div><div><dt className="text-slate-500">Grade</dt><dd className="mt-1 font-semibold text-slate-800">{viewGroup.gradeName}</dd></div><div className="col-span-2"><dt className="text-slate-500">Subject</dt><dd className="mt-1 font-semibold text-slate-800">{viewGroup.subjectName} ({viewGroup.subjectCode})</dd></div></dl>
                    <div className="mt-5"><p className="text-sm font-medium text-slate-600">Assigned Sections</p><div className="mt-2 flex flex-wrap gap-2">{viewGroup.rows.map((row) => <span key={row.id} className="rounded-lg bg-brand-soft px-3 py-1.5 text-sm font-semibold text-brand">Section {row.sectionName}</span>)}</div></div>
                    <div className="mt-6 flex justify-end"><button type="button" onClick={() => setViewGroup(null)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">Close</button></div>
                </section>
            </div>}

            {deleteGroup && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/45 p-4">
                <section role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-600"><Trash2 size={19} /></div>
                    <h3 className="mt-4 text-lg font-bold text-slate-900">Delete Grade Assignment?</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-600">This removes {deleteGroup.facultyName}'s {deleteGroup.subjectName} assignment for {deleteGroup.gradeName}, including all {deleteGroup.rows.length} selected section allocation(s). This cannot be undone.</p>
                    <div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setDeleteGroup(null)} disabled={deleting} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600">Cancel</button><button type="button" onClick={() => void removeGroup()} disabled={deleting} className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">{deleting ? "Deleting…" : "Delete Assignment"}</button></div>
                </section>
            </div>}
        </div>
    );
}
