import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, ArrowRight, CalendarDays, RefreshCw } from "lucide-react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

import MyClassCard from "../../faculty/components/MyClassCard";
import { endClass, getMyClassesToday, startClass } from "../../faculty/services/facultyService";
import type { FacultyClass } from "../../faculty/types/facultyClass";

function toLocalDateTime(date: string, time: string) {
    const normalizedTime = time.length === 5 ? `${time}:00` : time;
    return new Date(`${date}T${normalizedTime}`);
}

function getClassStartState(item: FacultyClass, now: Date) {
    const start = toLocalDateTime(item.sessionDate, item.scheduledStartTime);
    const end = toLocalDateTime(item.sessionDate, item.scheduledEndTime);
    const canStart = now >= new Date(start.getTime() - 15 * 60 * 1000) && now < end;
    return { start, end, canStart, upcoming: now < new Date(start.getTime() - 15 * 60 * 1000) };
}

export default function FacultyTodayClasses() {
    const navigate = useNavigate();
    const [classes, setClasses] = useState<FacultyClass[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [actionLoading, setActionLoading] = useState<number | null>(null);
    const [clockTick, setClockTick] = useState(Date.now());

    const fetchClasses = useCallback(async (silent = false) => {
        try {
            if (!silent) setLoading(true);
            setError("");
            setClasses(await getMyClassesToday());
        } catch (error: any) {
            console.error("Failed to load faculty classes:", error);
            setError(error?.response?.data?.message || "Unable to load today's classes.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void fetchClasses();
        const refreshId = window.setInterval(() => {
            setClockTick(Date.now());
            if (document.visibilityState === "visible") void fetchClasses(true);
        }, 60_000);
        return () => window.clearInterval(refreshId);
    }, [fetchClasses]);

    const visibleClasses = useMemo(() => {
        const now = new Date();
        const ranked = classes
            .filter((item) => item.status !== "CANCELLED")
            .map((item) => {
                const timing = getClassStartState(item, now);
                const rank = item.status === "IN_PROGRESS" ? 0
                    : item.status === "NOT_STARTED" && timing.canStart ? 1
                    : item.status === "NOT_STARTED" && timing.upcoming ? 2
                    : item.status === "COMPLETED" ? 3 : 4;
                return { item, rank, start: timing.start };
            })
            .sort((a, b) => a.rank - b.rank || a.start.getTime() - b.start.getTime());
        const useful = ranked.filter((entry) => entry.rank <= 2);
        const selected = useful.length >= 2 ? useful.slice(0, 2) : [
            ...useful,
            ...ranked.filter((entry) => entry.rank > 2).slice(0, 2 - useful.length),
        ];
        return selected.map((entry) => entry.item);
    }, [classes, clockTick]);

    const handleStart = async (classItem: FacultyClass) => {
        try {
            setActionLoading(classItem.timetableId);
            await startClass(classItem.timetableId);
            toast.success(`${classItem.subjectName} class started.`);
            await fetchClasses(true);
        } catch (error: any) {
            const message = error?.response?.data?.message || "Unable to start the class.";
            toast.error(message);
            setError(message);
        } finally {
            setActionLoading(null);
        }
    };

    const handleEnd = async (classItem: FacultyClass) => {
        if (classItem.sessionId === null) {
            toast.error("No active class session was found.");
            return;
        }
        try {
            setActionLoading(classItem.timetableId);
            await endClass(classItem.sessionId);
            toast.success(`${classItem.subjectName} class completed.`);
            await fetchClasses(true);
        } catch (error: any) {
            const message = error?.response?.data?.message || "Unable to end the class.";
            toast.error(message);
            setError(message);
        } finally {
            setActionLoading(null);
        }
    };

    return (
        <section className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <div className="flex items-center gap-2">
                        <CalendarDays size={20} className="text-brand" />
                        <h2 className="text-xl font-bold text-slate-800">Today's Classes</h2>
                    </div>
                    <p className="mt-1 text-sm text-slate-500">Your current class and what's coming up next.</p>
                </div>
                <div className="flex items-center gap-2">
                    <button type="button" onClick={() => void fetchClasses()} disabled={loading}
                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60">
                        <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
                    </button>
                    <button type="button" onClick={() => navigate("/my-classes")}
                        className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-hover">
                        View All Classes <ArrowRight size={15} />
                    </button>
                </div>
            </div>

            {error && <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                <AlertCircle size={18} className="mt-0.5 shrink-0" /><span>{error}</span>
            </div>}

            {loading ? (
                <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-12 shadow-sm">
                    <div className="flex items-center gap-3 text-sm text-slate-500"><RefreshCw size={18} className="animate-spin text-brand" /> Loading today's classes…</div>
                </div>
            ) : visibleClasses.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center shadow-sm">
                    <CalendarDays size={32} className="mx-auto text-slate-300" />
                    <h3 className="mt-3 font-semibold text-slate-700">No classes scheduled today</h3>
                    <p className="mt-1 text-sm text-slate-400">Your approved timetable doesn't contain any classes for today.</p>
                </div>
            ) : (
                <div className="space-y-4">
                    {visibleClasses.map((classItem) => {
                        const isBusy = actionLoading !== null && (
                            actionLoading === classItem.timetableId ||
                            (classItem.sessionId !== null && actionLoading === classItem.sessionId)
                        );
                        return <div key={classItem.timetableId} className={isBusy ? "pointer-events-none opacity-60" : ""}>
                            <MyClassCard classItem={classItem} onStart={handleStart} onEnd={handleEnd} />
                        </div>;
                    })}
                </div>
            )}
            {!loading && classes.length > visibleClasses.length && (
                <p className="text-right text-xs text-slate-400">Showing the most relevant {visibleClasses.length} of {classes.length} classes scheduled today.</p>
            )}
        </section>
    );
}
