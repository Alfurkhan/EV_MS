import { useEffect, useState } from "react";
import { ArrowDownUp, BookOpen, ChevronLeft, ChevronRight, Clock3, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import {
    getAdminSyllabusHistory,
    getAdminSyllabusOverview,
    getAdminSyllabusSubjectDetails,
    type AdminHistoryItem,
    type AdminHistoryPage,
    type AdminSyllabusOverview,
    type AdminSubjectDetails,
} from "../services/adminSyllabusService";

type Tab = "overview" | "history";
const selectClass = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-brand";
const cardClass = "rounded-xl border border-slate-200 bg-white p-4";

function percent(value: number) { return `${Math.max(0, Math.min(100, value))}%`; }
function dateTime(value: string) {
    return new Date(value).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}
function ProgressBar({ value }: { value: number }) {
    return <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand transition-all" style={{ width: percent(value) }} /></div>;
}
function Metric({ label, value, helper }: { label: string; value: string | number; helper?: string }) {
    return <div className={cardClass}><p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold text-slate-800">{value}</p>{helper && <p className="mt-1 text-xs text-slate-500">{helper}</p>}</div>;
}
function HistoryRow({ item }: { item: AdminHistoryItem }) {
    const actionLabel = item.actionType === "COMPLETED" ? "Marked completed" :
        item.actionType === "REOPENED" ? "Reopened" : "Updated remarks";
    const actionColor = item.actionType === "COMPLETED" ? "text-emerald-700 bg-emerald-50" :
        item.actionType === "REOPENED" ? "text-amber-700 bg-amber-50" : "text-blue-700 bg-blue-50";
    return (
        <div className="flex gap-3 px-4 py-4">
            <div className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600"><Clock3 size={17}/></div>
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-slate-800">{item.facultyName}</p>
                    <time className="text-xs text-slate-500">{dateTime(item.occurredAt)}</time>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${actionColor}`}>{actionLabel}</span>
                    <span className="text-xs text-slate-500">{item.academicYearName} · {item.gradeName} · {item.sectionName} · {item.subjectName}</span>
                </div>
                <p className="mt-2 text-sm text-slate-700">{item.unitTitle ? `${item.unitTitle} · ` : ""}{item.topicNumbering ? `${item.topicNumbering} ` : ""}{item.topicTitle}</p>
                {item.actionType === "REMARKS_UPDATED" && item.newRemarks && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-500">Remark: {item.newRemarks}</p>}
            </div>
        </div>
    );
}

export default function AdminSyllabusOversightPage() {
    const [tab, setTab] = useState<Tab>("overview");
    const [overview, setOverview] = useState<AdminSyllabusOverview | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshKey, setRefreshKey] = useState(0);
    const [yearId, setYearId] = useState("");
    const [gradeId, setGradeId] = useState("");
    const [sectionId, setSectionId] = useState("");
    const [details, setDetails] = useState<AdminSubjectDetails | null>(null);
    const [detailsLoading, setDetailsLoading] = useState(false);
    const [history, setHistory] = useState<AdminHistoryPage | null>(null);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [actionType, setActionType] = useState("");
    const [facultyId, setFacultyId] = useState("");
    const [subjectId, setSubjectId] = useState("");
    const [sortDirection, setSortDirection] = useState<"ASC" | "DESC">("DESC");
    const [historyPage, setHistoryPage] = useState(0);

    useEffect(() => {
        let active = true;
        setLoading(true);
        getAdminSyllabusOverview({
            ...(yearId ? { academicYearId: Number(yearId) } : {}),
            ...(gradeId ? { gradeId: Number(gradeId) } : {}),
            ...(sectionId ? { sectionId: Number(sectionId) } : {}),
        }).then(data => {
            if (!active) return;
            setOverview(data);
        }).catch(error => {
            if (active) toast.error(error?.response?.data?.message ?? "Could not load syllabus oversight.");
        }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [yearId, gradeId, sectionId, refreshKey]);

    useEffect(() => {
        if (tab !== "history") return;
        let active = true;
        setHistoryLoading(true);
        getAdminSyllabusHistory({
            ...(yearId ? { academicYearId: Number(yearId) } : {}),
            ...(gradeId ? { gradeId: Number(gradeId) } : {}),
            ...(sectionId ? { sectionId: Number(sectionId) } : {}),
            ...(subjectId ? { subjectId: Number(subjectId) } : {}),
            ...(facultyId ? { facultyId: Number(facultyId) } : {}),
            ...(actionType ? { actionType } : {}),
            page: historyPage, size: 20, sortDirection,
        }).then(data => { if (active) setHistory(data); })
            .catch(error => { if (active) toast.error(error?.response?.data?.message ?? "Could not load syllabus activity history."); })
            .finally(() => { if (active) setHistoryLoading(false); });
        return () => { active = false; };
    }, [tab, yearId, gradeId, sectionId, subjectId, facultyId, actionType, historyPage, sortDirection, refreshKey]);

    const grades = overview?.grades.filter(item => !yearId || item.academicYearId === Number(yearId)) ?? [];
    const sections = overview?.sections.filter(item => !gradeId || item.gradeId === Number(gradeId)) ?? [];

    const openDetails = async (subjectId: number) => {
        const subject = overview?.subjects.find(item => item.subjectId === subjectId);
        if (!subject) return;
        setDetailsLoading(true);
        try {
            const result = await getAdminSyllabusSubjectDetails({
                academicYearId: subject.academicYearId, gradeId: subject.gradeId,
                sectionId: subject.sectionId, subjectId,
            });
            setDetails(result);
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not load subject details.");
        } finally { setDetailsLoading(false); }
    };

    const clearFilters = () => {
        setYearId(""); setGradeId(""); setSectionId(""); setSubjectId(""); setFacultyId("");
        setDetails(null); setHistoryPage(0);
    };

    return (
        <div className="mx-auto max-w-7xl space-y-6">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-slate-800 sm:text-3xl">Syllabus Oversight</h1>
                    <p className="mt-1 text-sm text-slate-500">Monitor syllabus coverage, learning progress and faculty activity across the school.</p>
                </div>
                <button type="button" onClick={() => setRefreshKey(v => v + 1)} disabled={loading || historyLoading} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60">
                    <RefreshCw size={16} className={loading || historyLoading ? "animate-spin" : ""}/> Refresh
                </button>
            </header>

            <div className="flex gap-1 border-b border-slate-200">
                <button onClick={() => setTab("overview")} className={`border-b-2 px-4 py-3 text-sm font-semibold ${tab === "overview" ? "border-brand text-brand" : "border-transparent text-slate-500 hover:text-slate-800"}`}>Overview</button>
                <button onClick={() => { setTab("history"); setHistoryPage(0); }} className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold ${tab === "history" ? "border-brand text-brand" : "border-transparent text-slate-500 hover:text-slate-800"}`}><Clock3 size={15}/> Activity History</button>
            </div>

            <section className={`${cardClass} space-y-3`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-700">Filter syllabus records</p>
                    {(yearId || gradeId || sectionId) && <button onClick={clearFilters} className="text-xs font-semibold text-brand hover:underline">Clear filters</button>}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <label className="space-y-1.5"><span className="text-xs font-medium text-slate-500">Academic year</span><select className={selectClass} value={yearId} onChange={e => { setYearId(e.target.value); setGradeId(""); setSectionId(""); setDetails(null); setHistoryPage(0); }}><option value="">All academic years</option>{overview?.academicYears.map(y => <option key={y.id} value={y.id}>{y.name}{y.active ? " (Active)" : ""}</option>)}</select></label>
                    <label className="space-y-1.5"><span className="text-xs font-medium text-slate-500">Grade</span><select className={selectClass} value={gradeId} onChange={e => { setGradeId(e.target.value); setSectionId(""); setDetails(null); setHistoryPage(0); }}><option value="">All grades</option>{grades.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
                    <label className="space-y-1.5"><span className="text-xs font-medium text-slate-500">Section</span><select className={selectClass} value={sectionId} onChange={e => { setSectionId(e.target.value); setDetails(null); setHistoryPage(0); }}><option value="">All sections</option>{sections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
                </div>
            </section>

            {tab === "overview" ? (
                <>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        <Metric label="Overall completion" value={loading ? "—" : percent(overview?.completionPercentage ?? 0)} helper="Based on completed learning items"/>
                        <Metric label="Completed items" value={loading ? "—" : (overview?.completedItems ?? 0).toLocaleString()} helper={`of ${(overview?.totalItems ?? 0).toLocaleString()} learning items`}/>
                        <Metric label="Faculty assignments" value={loading ? "—" : (overview?.assignedFacultyCount ?? 0).toLocaleString()} helper="Across filtered subjects and sections"/>
                        <Metric label="Syllabuses uploaded" value={loading ? "—" : (overview?.uploadedSyllabusCount ?? 0).toLocaleString()} helper="Faculty syllabus records"/>
                    </div>

                    <section className={`${cardClass} overflow-hidden p-0`}>
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
                            <div><h2 className="font-semibold text-slate-800">Subject-wise progress</h2><p className="mt-0.5 text-xs text-slate-500">Select a subject row to inspect its unit and faculty breakdown.</p></div>
                            <span className="text-xs text-slate-500">{overview?.subjects.length ?? 0} subject/class records</span>
                        </div>
                        {loading ? <div className="p-10 text-center text-sm text-slate-500">Loading syllabus progress…</div> :
                            !overview?.subjects.length ? <div className="p-10 text-center"><BookOpen className="mx-auto text-slate-300" size={30}/><p className="mt-2 font-medium text-slate-700">No syllabus assignments found</p><p className="mt-1 text-sm text-slate-500">Try another academic year or check faculty grade assignments.</p></div> :
                            <div className="divide-y divide-slate-100">
                                {overview.subjects.map((subject, index) => (
                                    <button key={`${subject.academicYearId}-${subject.gradeId}-${subject.sectionId}-${subject.subjectId}-${index}`} onClick={() => void openDetails(subject.subjectId)} className="grid w-full grid-cols-1 items-center gap-3 px-5 py-4 text-left transition hover:bg-slate-50 md:grid-cols-[minmax(0,1.4fr)_minmax(180px,1fr)_auto_auto]">
                                        <div className="min-w-0"><p className="font-semibold text-slate-800">{subject.subjectName} <span className="font-normal text-slate-400">({subject.subjectCode})</span></p><p className="mt-1 text-xs text-slate-500">{subject.academicYearName} · {subject.gradeName} · Section {subject.sectionName}</p><p className="mt-1 truncate text-xs text-slate-500">{subject.facultyNames.length ? subject.facultyNames.join(", ") : "No faculty assigned"}</p></div>
                                        <div className="space-y-1.5"><div className="flex justify-between text-xs"><span className="text-slate-500">{subject.completedItems}/{subject.totalItems} completed</span><span className="font-semibold text-slate-700">{percent(subject.completionPercentage)}</span></div><ProgressBar value={subject.completionPercentage}/></div>
                                        <div className="text-xs text-slate-500">{subject.uploadedSyllabusCount}/{subject.assignedFacultyCount} uploaded</div>
                                        <ChevronRight className="hidden text-slate-400 md:block" size={18}/>
                                    </button>
                                ))}
                            </div>}
                    </section>

                    {detailsLoading && <div className="text-center text-sm text-slate-500">Loading subject details…</div>}
                    {details && <section className={`${cardClass} space-y-4`}>
                        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-800">{details.subjectName} · Subject details</h2><p className="text-sm text-slate-500">{details.academicYearName} · {details.gradeName} · Section {details.sectionName}</p></div><button onClick={() => setDetails(null)} className="text-sm font-semibold text-brand hover:underline">Close details</button></div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3"><Metric label="Completion" value={percent(details.completionPercentage)}/><Metric label="Learning items" value={`${details.completedItems}/${details.totalItems}`}/><Metric label="Syllabus coverage" value={`${details.uploadedSyllabusCount}/${details.assignedFacultyCount}`} helper="Faculty syllabuses uploaded"/></div>
                        <div><p className="mb-2 text-sm font-semibold text-slate-700">Assigned faculty</p><div className="flex flex-wrap gap-2">{details.facultyNames.map(name => <span key={name} className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700">{name}</span>)}</div></div>
                        <div><p className="mb-3 text-sm font-semibold text-slate-700">Unit-wise progress</p>{details.units.length ? <div className="space-y-3">{details.units.map((unit, i) => <div key={`${unit.facultyName}-${unit.unitTitle}-${i}`} className="rounded-lg border border-slate-100 p-3"><div className="flex flex-wrap justify-between gap-2"><p className="text-sm font-semibold text-slate-800">{unit.unitTitle}</p><p className="text-xs text-slate-500">{unit.facultyName}</p></div><div className="mt-2 flex items-center gap-3"><div className="flex-1"><ProgressBar value={unit.completionPercentage}/></div><span className="w-20 text-right text-xs font-semibold text-slate-600">{unit.completedItems}/{unit.totalItems} · {percent(unit.completionPercentage)}</span></div></div>)}</div> : <p className="text-sm text-slate-500">No unit headings are available in the uploaded syllabuses.</p>}</div>
                    </section>}
                </>
            ) : (
                <section className={`${cardClass} overflow-hidden p-0`}>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                        <div><h2 className="font-semibold text-slate-800">Syllabus activity history</h2><p className="mt-0.5 text-xs text-slate-500">A read-only record of faculty completion and remarks activity.</p></div>
                        <div className="flex flex-wrap items-center gap-2"><select value={facultyId} onChange={e => { setFacultyId(e.target.value); setHistoryPage(0); }} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"><option value="">All faculty</option>{overview?.faculties.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select><select value={subjectId} onChange={e => { setSubjectId(e.target.value); setHistoryPage(0); }} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"><option value="">All subjects</option>{Array.from(new Map((overview?.subjects ?? []).map(s => [s.subjectId, s.subjectName])).entries()).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select><select value={actionType} onChange={e => { setActionType(e.target.value); setHistoryPage(0); }} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"><option value="">All actions</option><option value="COMPLETED">Completed</option><option value="REOPENED">Reopened</option><option value="REMARKS_UPDATED">Remarks updated</option></select><button onClick={() => setSortDirection(v => v === "DESC" ? "ASC" : "DESC")} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600"><ArrowDownUp size={14}/>{sortDirection === "DESC" ? "Newest" : "Oldest"}</button></div>
                    </div>
                    {historyLoading ? <div className="p-10 text-center text-sm text-slate-500">Loading activity history…</div> :
                        !history?.items.length ? <div className="p-10 text-center"><Clock3 className="mx-auto text-slate-300" size={30}/><p className="mt-2 font-medium text-slate-700">No activity found</p><p className="mt-1 text-sm text-slate-500">Try changing the selected filters.</p></div> :
                        <div className="divide-y divide-slate-100">{history.items.map(item => <HistoryRow key={item.id} item={item}/>)}</div>}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3"><p className="text-xs text-slate-500">{history?.totalElements ?? 0} activities · Page {(history?.page ?? 0) + 1} of {Math.max(history?.totalPages ?? 0, 1)}</p><div className="flex gap-2"><button disabled={!history || history.page <= 0 || historyLoading} onClick={() => setHistoryPage(p => Math.max(0, p - 1))} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 disabled:opacity-40"><ChevronLeft size={14}/> Previous</button><button disabled={!history || history.page + 1 >= history.totalPages || historyLoading} onClick={() => setHistoryPage(p => p + 1)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 disabled:opacity-40">Next <ChevronRight size={14}/></button></div></div>
                </section>
            )}
        </div>
    );
}
