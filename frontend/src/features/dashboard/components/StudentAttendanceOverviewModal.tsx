import { useEffect, useMemo, useState } from "react";
import { CalendarDays, X } from "lucide-react";
import toast from "react-hot-toast";
import { getMyAttendance } from "../../faculty/services/facultyService";
import type { AttendanceResponse } from "../../faculty/types/attendance";

interface StudentAttendanceOverviewModalProps {
    open: boolean;
    onClose: () => void;
}

type AttendanceTotals = {
    total: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
    percentage: number | null;
};

function dateKey(date: Date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function currentWeek() {
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    return { start, end };
}

function formatDate(value: string | Date) {
    const date = typeof value === "string" ? new Date(`${value}T00:00:00`) : value;
    return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function totals(records: AttendanceResponse[]): AttendanceTotals {
    const present = records.filter((item) => item.status === "PRESENT").length;
    const absent = records.filter((item) => item.status === "ABSENT").length;
    const late = records.filter((item) => item.status === "LATE").length;
    const excused = records.filter((item) => item.status === "EXCUSED").length;
    const total = records.length;
    return {
        total, present, absent, late, excused,
        percentage: total ? Math.round(((present + late) / total) * 1000) / 10 : null,
    };
}

function percentage(value: number | null) {
    return value === null ? "—" : `${value.toFixed(1)}%`;
}

export default function StudentAttendanceOverviewModal({ open, onClose }: StudentAttendanceOverviewModalProps) {
    const [records, setRecords] = useState<AttendanceResponse[]>([]);
    const [loading, setLoading] = useState(false);
    const [subject, setSubject] = useState("ALL");
    const [selectedDate, setSelectedDate] = useState("ALL");
    const { start, end } = useMemo(currentWeek, []);

    useEffect(() => {
        if (!open) return;
        let active = true;
        setLoading(true);
        getMyAttendance()
            .then((response) => {
                if (active) setRecords(response);
            })
            .catch((error) => {
                console.error("Failed to load personal attendance overview:", error);
                if (active) toast.error("Unable to load your attendance details.");
            })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [open]);

    const weekRecords = useMemo(() => {
        const from = dateKey(start);
        const to = dateKey(end);
        return records.filter((item) => item.sessionDate >= from && item.sessionDate <= to);
    }, [records, start, end]);

    const subjects = useMemo(
        () => [...new Set(weekRecords.map((item) => item.subjectName).filter(Boolean))].sort(),
        [weekRecords],
    );
    const dates = useMemo(
        () => [...new Set(weekRecords.map((item) => item.sessionDate))].sort(),
        [weekRecords],
    );
    const filtered = useMemo(
        () => weekRecords.filter((item) =>
            (subject === "ALL" || item.subjectName === subject)
            && (selectedDate === "ALL" || item.sessionDate === selectedDate)
        ),
        [weekRecords, subject, selectedDate],
    );
    const summary = useMemo(() => totals(filtered), [filtered]);
    const subjectSummaries = useMemo(() => {
        const grouped = new Map<string, AttendanceResponse[]>();
        filtered.forEach((item) => {
            const key = item.subjectName || "Subject";
            grouped.set(key, [...(grouped.get(key) ?? []), item]);
        });
        return [...grouped.entries()].map(([name, items]) => ({ name, ...totals(items) }))
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [filtered]);
    const dailyGroups = useMemo(() => {
        const grouped = new Map<string, AttendanceResponse[]>();
        filtered.forEach((item) => grouped.set(item.sessionDate, [...(grouped.get(item.sessionDate) ?? []), item]));
        return [...grouped.entries()].sort(([a], [b]) => b.localeCompare(a));
    }, [filtered]);

    useEffect(() => {
        if (subject !== "ALL" && !subjects.includes(subject)) setSubject("ALL");
    }, [subject, subjects]);

    if (!open) return null;
    const selectClass = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15";

    return (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-sm sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
            <section role="dialog" aria-modal="true" aria-labelledby="student-attendance-overview-title" className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
                <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:px-6">
                    <div>
                        <h2 id="student-attendance-overview-title" className="text-lg font-semibold text-slate-800 sm:text-xl">My Attendance Overview</h2>
                        <p className="mt-1 flex items-center gap-2 text-sm text-slate-500"><CalendarDays size={15}/>{formatDate(start)} – {formatDate(end)}</p>
                        <p className="mt-1 text-xs text-slate-400">This report contains only your own recorded attendance.</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close attendance overview" className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"><X size={20}/></button>
                </header>

                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                        {[
                            { label: "Classes recorded", value: summary.total, tone: "text-slate-800" },
                            { label: "Present", value: summary.present, tone: "text-emerald-700" },
                            { label: "Absent", value: summary.absent, tone: "text-rose-700" },
                            { label: "Late", value: summary.late, tone: "text-amber-700" },
                            { label: "Excused", value: summary.excused, tone: "text-sky-700" },
                            { label: "Attendance", value: percentage(summary.percentage), tone: "text-brand" },
                        ].map((item) => <div key={item.label} className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-3"><p className="text-xs text-slate-500">{item.label}</p><p className={`mt-1 text-xl font-semibold ${item.tone}`}>{item.value}</p></div>)}
                    </div>

                    <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                        <div className="mb-3"><h3 className="text-sm font-semibold text-slate-800">Filter your attendance</h3><p className="mt-0.5 text-xs text-slate-500">Narrow your weekly report by subject or recorded date.</p></div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <label className="space-y-1"><span className="text-xs font-medium text-slate-500">Subject</span><select className={selectClass} value={subject} onChange={(event) => setSubject(event.target.value)}><option value="ALL">All my subjects</option>{subjects.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
                            <label className="space-y-1"><span className="text-xs font-medium text-slate-500">Date</span><select className={selectClass} value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)}><option value="ALL">All days this week</option>{dates.map((item) => <option key={item} value={item}>{formatDate(item)}</option>)}</select></label>
                        </div>
                    </section>

                    {loading ? <p className="py-10 text-center text-sm text-slate-500">Loading your attendance...</p> : (
                        <>
                            <section className="rounded-xl border border-slate-200">
                                <div className="border-b border-slate-200 px-4 py-3"><h3 className="font-semibold text-slate-800">Attendance by subject</h3><p className="mt-0.5 text-xs text-slate-500">Your recorded attendance percentage for each subject this week.</p></div>
                                {subjectSummaries.length === 0 ? <p className="px-4 py-8 text-center text-sm text-slate-500">No attendance records match these filters for this week.</p> : <div className="divide-y divide-slate-100">{subjectSummaries.map((item) => <div key={item.name} className="flex items-center justify-between gap-4 px-4 py-3"><div className="min-w-0"><p className="font-medium text-slate-800">{item.name}</p><p className="text-xs text-slate-500">{item.present} present · {item.absent} absent · {item.late} late · {item.excused} excused</p></div><p className="shrink-0 font-semibold text-slate-800">{percentage(item.percentage)}</p></div>)}</div>}
                            </section>

                            <section className="rounded-xl border border-slate-200">
                                <div className="border-b border-slate-200 px-4 py-3"><h3 className="font-semibold text-slate-800">Daily attendance records</h3><p className="mt-0.5 text-xs text-slate-500">Your class-by-class attendance for each recorded day.</p></div>
                                {dailyGroups.length === 0 ? <p className="px-4 py-8 text-center text-sm text-slate-500">No attendance records found for this week.</p> : <div className="divide-y divide-slate-100">{dailyGroups.map(([date, items]) => <div key={date} className="p-4"><p className="mb-3 text-sm font-semibold text-slate-800">{formatDate(date)}</p><div className="space-y-2">{items.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-3"><div><p className="text-sm font-medium text-slate-800">{item.subjectName}</p><p className="text-xs text-slate-500">{item.gradeName} · Section {item.sectionName}</p></div><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.status === "PRESENT" ? "bg-emerald-50 text-emerald-700" : item.status === "ABSENT" ? "bg-rose-50 text-rose-700" : item.status === "LATE" ? "bg-amber-50 text-amber-700" : "bg-sky-50 text-sky-700"}`}>{item.status}</span></div>)}</div></div>)}</div>}
                            </section>
                        </>
                    )}
                </div>

                <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 px-5 py-3 sm:px-6"><p className="text-xs text-slate-400">Personal attendance · Current week</p><button type="button" onClick={onClose} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white transition hover:opacity-90">Close</button></footer>
            </section>
        </div>
    );
}
