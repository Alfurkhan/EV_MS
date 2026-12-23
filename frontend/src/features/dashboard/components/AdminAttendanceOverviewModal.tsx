import { useEffect, useMemo, useState } from "react";
import { CalendarDays, X } from "lucide-react";
import toast from "react-hot-toast";
import { getAdminAttendanceBetween } from "../../faculty/services/facultyService";
import type { AttendanceResponse } from "../../faculty/types/attendance";

type BreakdownBy = "GRADE" | "SECTION" | "SUBJECT";

interface AdminAttendanceOverviewModalProps {
    open: boolean;
    onClose: () => void;
}

interface AttendanceTotals {
    total: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
    percentage: number | null;
}

function getWeekRange() {
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const day = start.getDay();
    start.setDate(start.getDate() - (day === 0 ? 6 : day - 1));
    const end = new Date(start);
    end.setDate(start.getDate() + 5);
    return { start, end };
}

function toDateKey(date: Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function formatDate(value: string | Date) {
    const date = typeof value === "string" ? new Date(`${value}T00:00:00`) : value;
    return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

function getTotals(records: AttendanceResponse[]): AttendanceTotals {
    const present = records.filter((record) => record.status === "PRESENT").length;
    const absent = records.filter((record) => record.status === "ABSENT").length;
    const late = records.filter((record) => record.status === "LATE").length;
    const excused = records.filter((record) => record.status === "EXCUSED").length;
    const total = records.length;
    return {
        total,
        present,
        absent,
        late,
        excused,
        percentage: total ? Math.round(((present + late) / total) * 10000) / 100 : null,
    };
}

function formatPercentage(value: number | null) {
    return value === null ? "—" : `${value.toFixed(1)}%`;
}

export default function AdminAttendanceOverviewModal({
    open,
    onClose,
}: AdminAttendanceOverviewModalProps) {
    const [records, setRecords] = useState<AttendanceResponse[]>([]);
    const [loading, setLoading] = useState(false);
    const [breakdownBy, setBreakdownBy] = useState<BreakdownBy>("GRADE");
    const [grade, setGrade] = useState("ALL");
    const [section, setSection] = useState("ALL");
    const [subject, setSubject] = useState("ALL");
    const [selectedDate, setSelectedDate] = useState("ALL");

    const { start: weekStart, end: weekEnd } = useMemo(getWeekRange, []);

    useEffect(() => {
        if (!open) return;
        let active = true;
        setLoading(true);
        getAdminAttendanceBetween(toDateKey(weekStart), toDateKey(weekEnd))
            .then((response) => {
                if (active) setRecords(response);
            })
            .catch((error) => {
                console.error("Failed to load Admin attendance overview:", error);
                if (active) toast.error("Unable to load school attendance details.");
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [open]);

    const weekRecords = useMemo(() => {
        const from = toDateKey(weekStart);
        const to = toDateKey(weekEnd);
        return records.filter((record) => record.sessionDate >= from && record.sessionDate <= to);
    }, [records, weekStart, weekEnd]);

    const grades = useMemo(
        () => [...new Set(weekRecords.map((record) => record.gradeName).filter(Boolean))].sort(),
        [weekRecords]
    );
    const sections = useMemo(
        () => [...new Set(weekRecords
            .filter((record) => grade === "ALL" || record.gradeName === grade)
            .map((record) => `${record.gradeName} · ${record.sectionName}`)
            .filter(Boolean))].sort(),
        [weekRecords, grade]
    );
    const subjects = useMemo(
        () => [...new Set(weekRecords.map((record) => record.subjectName).filter(Boolean))].sort(),
        [weekRecords]
    );
    const dates = useMemo(
        () => [...new Set(weekRecords.map((record) => record.sessionDate))].sort(),
        [weekRecords]
    );

    const filteredRecords = useMemo(
        () => weekRecords.filter((record) =>
            (grade === "ALL" || record.gradeName === grade)
            && (section === "ALL" || `${record.gradeName} · ${record.sectionName}` === section)
            && (subject === "ALL" || record.subjectName === subject)
            && (selectedDate === "ALL" || record.sessionDate === selectedDate)
        ),
        [weekRecords, grade, section, subject, selectedDate]
    );

    const totals = useMemo(() => getTotals(filteredRecords), [filteredRecords]);

    const breakdown = useMemo(() => {
        const groups = new Map<string, AttendanceResponse[]>();
        filteredRecords.forEach((record) => {
            let key = record.gradeName;
            if (breakdownBy === "SECTION") key = `${record.gradeName} · ${record.sectionName}`;
            if (breakdownBy === "SUBJECT") key = record.subjectCode
                ? `${record.subjectName} (${record.subjectCode})`
                : record.subjectName;
            const group = groups.get(key) ?? [];
            group.push(record);
            groups.set(key, group);
        });
        return [...groups.entries()]
            .map(([label, items]) => ({ label, totals: getTotals(items) }))
            .sort((a, b) => a.label.localeCompare(b.label));
    }, [filteredRecords, breakdownBy]);

    const dailyBreakdown = useMemo(() => {
        const groups = new Map<string, AttendanceResponse[]>();
        filteredRecords.forEach((record) => {
            const group = groups.get(record.sessionDate) ?? [];
            group.push(record);
            groups.set(record.sessionDate, group);
        });
        return [...groups.entries()]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([date, items]) => ({ date, totals: getTotals(items) }));
    }, [filteredRecords]);

    useEffect(() => {
        if (section !== "ALL" && !sections.includes(section)) setSection("ALL");
    }, [section, sections]);

    if (!open) return null;

    const selectClass = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/10";

    return (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-sm" onClick={onClose}>
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="admin-attendance-overview-title"
                className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
                onClick={(event) => event.stopPropagation()}
            >
                <header className="flex shrink-0 items-start justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
                    <div>
                        <h2 id="admin-attendance-overview-title" className="text-lg font-semibold text-slate-800 sm:text-xl">School Attendance Overview</h2>
                        <p className="mt-1 flex items-center gap-2 text-sm text-slate-500">
                            <CalendarDays size={15} />
                            {formatDate(weekStart)} – {formatDate(weekEnd)}
                        </p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close attendance overview" className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800">
                        <X size={20} />
                    </button>
                </header>

                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                        {[
                            { label: "Students recorded", value: totals.total, tone: "text-slate-800" },
                            { label: "Present", value: totals.present, tone: "text-emerald-700" },
                            { label: "Absent", value: totals.absent, tone: "text-rose-700" },
                            { label: "Late", value: totals.late, tone: "text-amber-700" },
                            { label: "Excused", value: totals.excused, tone: "text-sky-700" },
                            { label: "Attendance", value: formatPercentage(totals.percentage), tone: "text-brand" },
                        ].map((item) => (
                            <div key={item.label} className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-3">
                                <p className="text-xs text-slate-500">{item.label}</p>
                                <p className={`mt-1 text-xl font-semibold ${item.tone}`}>{item.value}</p>
                            </div>
                        ))}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        <label className="space-y-1">
                            <span className="text-xs font-medium text-slate-500">Grade</span>
                            <select className={selectClass} value={grade} onChange={(event) => setGrade(event.target.value)}>
                                <option value="ALL">All grades</option>
                                {grades.map((item) => <option key={item} value={item}>{item}</option>)}
                            </select>
                        </label>
                        <label className="space-y-1">
                            <span className="text-xs font-medium text-slate-500">Section</span>
                            <select className={selectClass} value={section} onChange={(event) => setSection(event.target.value)}>
                                <option value="ALL">All sections</option>
                                {sections.map((item) => <option key={item} value={item}>{item}</option>)}
                            </select>
                        </label>
                        <label className="space-y-1">
                            <span className="text-xs font-medium text-slate-500">Subject</span>
                            <select className={selectClass} value={subject} onChange={(event) => setSubject(event.target.value)}>
                                <option value="ALL">All subjects</option>
                                {subjects.map((item) => <option key={item} value={item}>{item}</option>)}
                            </select>
                        </label>
                        <label className="space-y-1">
                            <span className="text-xs font-medium text-slate-500">Date</span>
                            <select className={selectClass} value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)}>
                                <option value="ALL">All days this week</option>
                                {dates.map((item) => <option key={item} value={item}>{formatDate(item)}</option>)}
                            </select>
                        </label>
                    </div>

                    <section className="rounded-xl border border-slate-200">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
                            <h3 className="font-semibold text-slate-800">Attendance by category</h3>
                            <div className="flex rounded-lg bg-slate-100 p-1">
                                {([
                                    ["GRADE", "Grade"],
                                    ["SECTION", "Section"],
                                    ["SUBJECT", "Subject"],
                                ] as const).map(([value, label]) => (
                                    <button
                                        key={value}
                                        type="button"
                                        onClick={() => setBreakdownBy(value)}
                                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${breakdownBy === value ? "bg-white text-brand shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="divide-y divide-slate-100">
                            {loading ? (
                                <p className="px-4 py-8 text-center text-sm text-slate-500">Loading attendance records...</p>
                            ) : breakdown.length === 0 ? (
                                <p className="px-4 py-8 text-center text-sm text-slate-500">No attendance records match these filters for this week.</p>
                            ) : breakdown.map((item) => (
                                <div key={item.label} className="flex items-center justify-between gap-4 px-4 py-3">
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-medium text-slate-800">{item.label}</p>
                                        <p className="mt-0.5 text-xs text-slate-500">{item.totals.present} present · {item.totals.absent} absent · {item.totals.late} late · {item.totals.excused} excused</p>
                                    </div>
                                    <div className="shrink-0 text-right">
                                        <p className="font-semibold text-slate-800">{formatPercentage(item.totals.percentage)}</p>
                                        <p className="text-xs text-slate-400">{item.totals.total} records</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>

                    <section className="rounded-xl border border-slate-200">
                        <div className="border-b border-slate-200 px-4 py-3">
                            <h3 className="font-semibold text-slate-800">Daily attendance</h3>
                            <p className="mt-0.5 text-xs text-slate-500">Daily totals after applying the filters above.</p>
                        </div>
                        <div className="divide-y divide-slate-100">
                            {dailyBreakdown.length === 0 ? (
                                <p className="px-4 py-6 text-center text-sm text-slate-500">No daily attendance data available.</p>
                            ) : dailyBreakdown.map((item) => (
                                <div key={item.date} className="flex items-center justify-between gap-4 px-4 py-3">
                                    <div>
                                        <p className="text-sm font-medium text-slate-800">{new Date(`${item.date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "long" })}</p>
                                        <p className="text-xs text-slate-500">{formatDate(item.date)} · {item.totals.total} records</p>
                                    </div>
                                    <p className="font-semibold text-slate-800">{formatPercentage(item.totals.percentage)}</p>
                                </div>
                            ))}
                        </div>
                    </section>
                </div>

                <footer className="flex shrink-0 items-center justify-between border-t border-slate-200 px-5 py-3 sm:px-6">
                    <p className="text-xs text-slate-400">Attendance percentage = Present + Late records.</p>
                    <button type="button" onClick={onClose} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white transition hover:opacity-90">Close</button>
                </footer>
            </section>
        </div>
    );
}
