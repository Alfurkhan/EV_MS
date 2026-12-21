import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ClipboardCheck, Clock3, RefreshCw, Users } from "lucide-react";
import { getAdminAssessments } from "../../assessments/services/adminAssessmentService";
import type { AdminAssessmentItem } from "../../assessments/types/adminAssessment";

export default function AssessmentOverview() {
    const [items, setItems] = useState<AdminAssessmentItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        setError(false);
        try {
            setItems(await getAdminAssessments());
        } catch (err) {
            console.error("Failed to load dashboard assessment overview:", err);
            setError(true);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { void load(); }, [load]);

    const summary = useMemo(() => ({
        total: items.filter((item) => item.status !== "ARCHIVED").length,
        published: items.filter((item) => item.status === "PUBLISHED").length,
        pending: items.reduce((sum, item) => sum + (item.pendingEvaluationCount ?? 0), 0),
        active: items.reduce((sum, item) => sum + (item.activeCount ?? 0), 0),
    }), [items]);

    const cards = [
        { label: "Active assessments", value: summary.total, icon: ClipboardCheck, tone: "bg-brand/10 text-brand" },
        { label: "Published", value: summary.published, icon: Clock3, tone: "bg-emerald-50 text-emerald-700" },
        { label: "Pending evaluation", value: summary.pending, icon: AlertCircle, tone: "bg-amber-50 text-amber-700" },
        { label: "Ongoing attempts", value: summary.active, icon: Users, tone: "bg-sky-50 text-sky-700" },
    ];

    return (
        <section className="rounded-2xl bg-white p-6 shadow-sm">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div><h2 className="text-xl font-semibold text-slate-800">Assessment Overview</h2><p className="mt-1 text-sm text-slate-500">A live snapshot of quizzes, exams and evaluation activity.</p></div>
                <div className="flex items-center gap-2">
                    <button type="button" onClick={() => void load()} disabled={loading} aria-label="Refresh assessment overview" title="Refresh" className="rounded-lg p-2 text-slate-500 transition hover:bg-brand-soft hover:text-brand disabled:opacity-50"><RefreshCw size={16} className={loading ? "animate-spin" : ""}/></button>
                    <Link to="/admin-assessments" className="rounded-lg px-3 py-1.5 text-sm font-medium text-brand transition hover:bg-brand/5">View assessments</Link>
                </div>
            </div>
            {error ? (
                <div className="rounded-xl bg-rose-50 px-4 py-6 text-center"><p className="text-sm text-rose-700">Assessment data couldn't be loaded.</p><button type="button" onClick={() => void load()} className="mt-2 text-sm font-semibold text-rose-700 hover:underline">Try again</button></div>
            ) : (
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                    {cards.map((card) => {
                        const Icon = card.icon;
                        return <div key={card.label} className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                            <div className="flex items-center justify-between gap-2"><span className="text-xs font-medium text-slate-500">{card.label}</span><span className={`flex h-9 w-9 items-center justify-center rounded-lg ${card.tone}`}><Icon size={17}/></span></div>
                            <p className="mt-3 text-2xl font-bold tabular-nums text-slate-900">{loading ? "—" : card.value}</p>
                        </div>;
                    })}
                </div>
            )}
        </section>
    );
}
