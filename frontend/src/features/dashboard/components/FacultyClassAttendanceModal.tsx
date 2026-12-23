import { useMemo, useState } from "react";
import { CalendarDays, X } from "lucide-react";
import type {
    FacultyClassAttendancePoint,
    FacultyClassAttendanceSummary,
} from "../../faculty/types/attendance";

interface FacultyClassAttendanceModalProps {
    open: boolean;
    weekStart: string;
    weekEnd: string;
    dailyAttendance: FacultyClassAttendancePoint[];
    classSummaries: FacultyClassAttendanceSummary[];
    overallAverage: number | null;
    onClose: () => void;
}

function formatDate(date: string) {
    return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
        day: "2-digit", month: "short", year: "numeric",
    });
}

function formatAttendance(value: number | null) {
    return value === null ? "—" : `${Number(value.toFixed(1))}%`;
}

const selectClass = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15";

export default function FacultyClassAttendanceModal({
    open, weekStart, weekEnd, dailyAttendance, classSummaries, overallAverage, onClose,
}: FacultyClassAttendanceModalProps) {
    const [grade, setGrade] = useState("ALL");
    const [section, setSection] = useState("ALL");
    const [subject, setSubject] = useState("ALL");
    const [selectedDate, setSelectedDate] = useState("ALL");

    const grades = useMemo(
        () => [...new Set(dailyAttendance.map((item) => item.gradeName).filter(Boolean))].sort(),
        [dailyAttendance],
    );
    const sections = useMemo(
        () => [...new Set(dailyAttendance
            .filter((item) => grade === "ALL" || item.gradeName === grade)
            .map((item) => `${item.gradeName} · ${item.sectionName}`))].sort(),
        [dailyAttendance, grade],
    );
    const subjects = useMemo(
        () => [...new Set(dailyAttendance
            .filter((item) => (grade === "ALL" || item.gradeName === grade)
                && (section === "ALL" || `${item.gradeName} · ${item.sectionName}` === section))
            .map((item) => item.subjectName).filter(Boolean))].sort(),
        [dailyAttendance, grade, section],
    );
    const dates = useMemo(
        () => [...new Set(dailyAttendance.map((item) => item.date))].sort(),
        [dailyAttendance],
    );

    const filteredDaily = useMemo(
        () => dailyAttendance.filter((item) =>
            (grade === "ALL" || item.gradeName === grade)
            && (section === "ALL" || `${item.gradeName} · ${item.sectionName}` === section)
            && (subject === "ALL" || item.subjectName === subject)
            && (selectedDate === "ALL" || item.date === selectedDate)
        ).sort((a, b) => a.date.localeCompare(b.date) || a.subjectName.localeCompare(b.subjectName)),
        [dailyAttendance, grade, section, subject, selectedDate],
    );

    const filteredSummaries = useMemo(
        () => classSummaries.filter((item) =>
            (grade === "ALL" || item.gradeName === grade)
            && (section === "ALL" || `${item.gradeName} · ${item.sectionName}` === section)
            && (subject === "ALL" || item.subjectName === subject)
        ).sort((a, b) => a.gradeName.localeCompare(b.gradeName) || a.sectionName.localeCompare(b.sectionName) || a.subjectName.localeCompare(b.subjectName)),
        [classSummaries, grade, section, subject],
    );

    const availableAverages = filteredSummaries
        .map((item) => item.attendance)
        .filter((value): value is number => value !== null);
    const average = availableAverages.length
        ? availableAverages.reduce((sum, value) => sum + value, 0) / availableAverages.length
        : null;

    const groupedByDate = useMemo(() => filteredDaily.reduce<Record<string, FacultyClassAttendancePoint[]>>(
        (groups, item) => {
            (groups[item.date] ??= []).push(item);
            return groups;
        }, {},
    ), [filteredDaily]);
    const sortedDates = Object.keys(groupedByDate).sort();

    if (!open) return null;

    return (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-sm sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
            <section role="dialog" aria-modal="true" aria-labelledby="faculty-attendance-overview-title" className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
                <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:px-6">
                    <div>
                        <h2 id="faculty-attendance-overview-title" className="text-lg font-semibold text-slate-800 sm:text-xl">Weekly Class Attendance</h2>
                        <p className="mt-1 flex items-center gap-2 text-sm text-slate-500"><CalendarDays size={15}/>{formatDate(weekStart)} – {formatDate(weekEnd)}</p>
                        <p className="mt-1 text-xs text-slate-400">Attendance is limited to your assigned classes and sections.</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close attendance overview" className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"><X size={20}/></button>
                </header>

                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
                    <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                        <div className="mb-3"><h3 className="text-sm font-semibold text-slate-800">Filter your class attendance</h3><p className="mt-0.5 text-xs text-slate-500">Narrow the report by grade, section, subject or date.</p></div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                            <label className="space-y-1"><span className="text-xs font-medium text-slate-500">Grade</span><select className={selectClass} value={grade} onChange={(event) => { setGrade(event.target.value); setSection("ALL"); }}><option value="ALL">All assigned grades</option>{grades.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
                            <label className="space-y-1"><span className="text-xs font-medium text-slate-500">Section</span><select className={selectClass} value={section} onChange={(event) => setSection(event.target.value)}><option value="ALL">All assigned sections</option>{sections.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
                            <label className="space-y-1"><span className="text-xs font-medium text-slate-500">Subject</span><select className={selectClass} value={subject} onChange={(event) => setSubject(event.target.value)}><option value="ALL">All assigned subjects</option>{subjects.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
                            <label className="space-y-1"><span className="text-xs font-medium text-slate-500">Date</span><select className={selectClass} value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)}><option value="ALL">All days this week</option>{dates.map((item) => <option key={item} value={item}>{formatDate(item)}</option>)}</select></label>
                        </div>
                    </section>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-xl border border-slate-200 px-4 py-3"><p className="text-xs text-slate-500">Assigned classes tracked</p><p className="mt-1 text-xl font-semibold text-slate-800">{filteredSummaries.length}</p></div>
                        <div className="rounded-xl border border-slate-200 px-4 py-3"><p className="text-xs text-slate-500">Average attendance</p><p className="mt-1 text-xl font-semibold text-brand">{formatAttendance(average ?? (grade === "ALL" && section === "ALL" && subject === "ALL" ? overallAverage : null))}</p></div>
                        <div className="rounded-xl border border-slate-200 px-4 py-3"><p className="text-xs text-slate-500">Days with records</p><p className="mt-1 text-xl font-semibold text-slate-800">{sortedDates.length}</p></div>
                    </div>

                    <section className="rounded-xl border border-slate-200">
                        <div className="border-b border-slate-200 px-4 py-3"><h3 className="font-semibold text-slate-800">Daily attendance</h3><p className="mt-0.5 text-xs text-slate-500">Attendance percentage for each class on each recorded day.</p></div>
                        {sortedDates.length === 0 ? <p className="px-4 py-8 text-center text-sm text-slate-500">No class attendance data matches these filters for this week.</p> : <div className="divide-y divide-slate-100">
                            {sortedDates.map((date) => {
                                const entries = groupedByDate[date];
                                return <div key={date} className="p-4">
                                    <div className="mb-3 flex items-center gap-2"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand"><CalendarDays size={17}/></span><div><p className="font-semibold text-slate-800">{entries[0].day}</p><p className="text-xs text-slate-500">{formatDate(date)}</p></div></div>
                                    <div className="space-y-2">{entries.map((entry) => <div key={entry.timetableId} className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                                        <div className="min-w-0"><p className="font-medium text-slate-800">{entry.subjectName}</p><p className="mt-0.5 text-sm text-slate-500">{entry.gradeName} · Section {entry.sectionName}</p></div>
                                        <div className="shrink-0 text-right"><p className="text-lg font-semibold text-slate-800">{formatAttendance(entry.attendance)}</p><p className="text-xs text-slate-400">Attendance</p></div>
                                    </div>)}</div>
                                </div>;
                            })}
                        </div>}
                    </section>

                    <section className="rounded-xl border border-slate-200">
                        <div className="border-b border-slate-200 px-4 py-3"><h3 className="font-semibold text-slate-800">Weekly class averages</h3><p className="mt-0.5 text-xs text-slate-500">Average for each assigned subject, grade and section.</p></div>
                        {filteredSummaries.length === 0 ? <p className="px-4 py-8 text-center text-sm text-slate-500">No weekly class averages match these filters.</p> : <div className="divide-y divide-slate-100">
                            {filteredSummaries.map((summary) => <div key={`${summary.subjectId}-${summary.gradeId}-${summary.sectionId}`} className="flex items-center justify-between gap-4 px-4 py-3">
                                <div className="min-w-0"><p className="font-medium text-slate-800">{summary.subjectName}</p><p className="text-sm text-slate-500">{summary.gradeName} · Section {summary.sectionName}</p></div>
                                <p className="shrink-0 font-semibold text-slate-800">{formatAttendance(summary.attendance)}</p>
                            </div>)}
                        </div>}
                    </section>
                </div>

                <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 px-5 py-3 sm:px-6">
                    <p className="text-xs text-slate-400">Only classes assigned to your Faculty account are included.</p>
                    <button type="button" onClick={onClose} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white transition hover:opacity-90">Close</button>
                </footer>
            </section>
        </div>
    );
}
