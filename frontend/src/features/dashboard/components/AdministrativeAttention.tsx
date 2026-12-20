import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, ArrowRight, BookOpen, CalendarClock, RefreshCw } from "lucide-react";

import { getSubjectCreationRequests } from "../../courses/services/subjectCreationRequestService";
import { getPendingTimetableApprovals } from "../../timetable/services/timetableService";

type PendingCounts = {
    subjects: number | null;
    timetables: number | null;
};

export default function AdministrativeAttention() {
    const navigate = useNavigate();
    const [counts, setCounts] = useState<PendingCounts>({ subjects: null, timetables: null });
    const [loading, setLoading] = useState(true);
    const [hasError, setHasError] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        setHasError(false);
        const [subjectResult, timetableResult] = await Promise.allSettled([
            getSubjectCreationRequests(),
            getPendingTimetableApprovals(),
        ]);

        setCounts({
            subjects: subjectResult.status === "fulfilled"
                ? subjectResult.value.filter((request) => request.status === "PENDING").length
                : null,
            timetables: timetableResult.status === "fulfilled"
                ? timetableResult.value.length
                : null,
        });
        setHasError(subjectResult.status === "rejected" || timetableResult.status === "rejected");
        setLoading(false);
    }, []);

    useEffect(() => { void load(); }, [load]);

    const total = (counts.subjects ?? 0) + (counts.timetables ?? 0);
    const hasPending = total > 0;

    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div>
                    <div className="flex items-center gap-2">
                        <h2 className="text-lg font-semibold text-slate-800">Administrative Attention</h2>
                        {!loading && hasPending && (
                            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                                {total} pending
                            </span>
                        )}
                    </div>
                    <p className="mt-1 text-sm text-slate-500">Requests that need an Admin review or decision.</p>
                </div>
                <button type="button" onClick={() => void load()} disabled={loading}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50">
                    <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
                </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
                <button type="button" onClick={() => navigate("/academic-management?tab=subjects")}
                    className="group flex items-center gap-3 rounded-xl border border-slate-200 p-4 text-left transition hover:border-brand/40 hover:bg-brand-soft/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand"><BookOpen size={20} /></span>
                    <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-800">Faculty Subject Requests</span>
                        <span className="mt-1 block text-xs text-slate-500">{loading ? "Checking pending requests…" : counts.subjects === null ? "Count unavailable" : counts.subjects === 1 ? "1 request awaiting review" : `${counts.subjects} requests awaiting review`}</span>
                    </span>
                    <span className="text-lg font-semibold tabular-nums text-slate-700">{loading || counts.subjects === null ? "—" : counts.subjects}</span>
                    <ArrowRight size={16} className="shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-brand" />
                </button>

                <button type="button" onClick={() => navigate("/timetable?requests=open")}
                    className="group flex items-center gap-3 rounded-xl border border-slate-200 p-4 text-left transition hover:border-brand/40 hover:bg-brand-soft/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><CalendarClock size={20} /></span>
                    <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-800">Timetable Requests</span>
                        <span className="mt-1 block text-xs text-slate-500">{loading ? "Checking pending requests…" : counts.timetables === null ? "Count unavailable" : counts.timetables === 1 ? "1 schedule awaiting review" : `${counts.timetables} schedules awaiting review`}</span>
                    </span>
                    <span className="text-lg font-semibold tabular-nums text-slate-700">{loading || counts.timetables === null ? "—" : counts.timetables}</span>
                    <ArrowRight size={16} className="shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-brand" />
                </button>
            </div>

            {!loading && hasError && (
                <p className="mt-3 flex items-center gap-2 text-xs text-amber-700">
                    <AlertCircle size={14} /> Some request counts could not be loaded. Use Refresh to try again.
                </p>
            )}
            {!loading && !hasError && !hasPending && (
                <p className="mt-4 text-center text-sm text-slate-500">You're all caught up. There are no pending requests.</p>
            )}
        </section>
    );
}
