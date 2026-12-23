import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ArrowUpRight, ClipboardCheck, Clock3, FileText, RefreshCw, Users, CheckCircle2, CalendarClock } from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import { getAdminAssessments } from "../../assessments/services/adminAssessmentService";
import { getFacultyAssessments } from "../../assessments/services/assessmentService";
import { getStudentAssessments } from "../../assessments/services/studentAssessmentService";
import type { AdminAssessmentItem } from "../../assessments/types/adminAssessment";
import type { Assessment } from "../../assessments/types/assessment";
import type { StudentAssessment } from "../../assessments/types/studentAssessment";

type OverviewCard = { label: string; value: number; icon: typeof ClipboardCheck; tone: string; to: string; hint: string };

export default function AssessmentOverview() {
    const { hasRole } = useAuth();
    const isAdmin = hasRole("ROLE_ADMIN");
    const isFaculty = hasRole("ROLE_FACULTY");
    const isStudent = hasRole("ROLE_STUDENT");
    const [adminItems, setAdminItems] = useState<AdminAssessmentItem[]>([]);
    const [facultyItems, setFacultyItems] = useState<Assessment[]>([]);
    const [studentItems, setStudentItems] = useState<StudentAssessment[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        setError(false);
        try {
            if (isAdmin) setAdminItems(await getAdminAssessments());
            else if (isFaculty) setFacultyItems(await getFacultyAssessments());
            else if (isStudent) setStudentItems(await getStudentAssessments());
        } catch (err) {
            console.error("Failed to load dashboard assessment overview:", err);
            setError(true);
        } finally {
            setLoading(false);
        }
    }, [isAdmin, isFaculty, isStudent]);

    useEffect(() => { void load(); }, [load]);

    const cards = useMemo<OverviewCard[]>(() => {
        if (isAdmin) {
            const summary = {
                total: adminItems.filter((item) => item.status !== "ARCHIVED").length,
                published: adminItems.filter((item) => item.status === "PUBLISHED").length,
                pending: adminItems.reduce((sum, item) => sum + (item.pendingEvaluationCount ?? 0), 0),
                active: adminItems.reduce((sum, item) => sum + (item.activeCount ?? 0), 0),
            };
            return [
                { label: "Total assessments", value: summary.total, icon: ClipboardCheck, tone: "bg-brand/10 text-brand", to: "/admin-assessments", hint: "View all assessments" },
                { label: "Published", value: summary.published, icon: Clock3, tone: "bg-emerald-50 text-emerald-700", to: "/admin-assessments?status=PUBLISHED", hint: "View published assessments" },
                { label: "Pending evaluation", value: summary.pending, icon: AlertCircle, tone: "bg-amber-50 text-amber-700", to: "/admin-assessments?attention=pending-evaluation", hint: "View assessments awaiting evaluation" },
                { label: "Ongoing attempts", value: summary.active, icon: Users, tone: "bg-sky-50 text-sky-700", to: "/admin-assessments?attention=ongoing-attempts", hint: "View assessments with active attempts" },
            ];
        }

        if (isFaculty) {
            const now = Date.now();
            const published = facultyItems.filter((item) => item.status === "PUBLISHED");
            const summary = {
                total: facultyItems.filter((item) => item.status !== "ARCHIVED").length,
                published: published.length,
                drafts: facultyItems.filter((item) => item.status === "DRAFT").length,
                open: published.filter((item) => new Date(item.availableFrom).getTime() <= now && new Date(item.availableUntil).getTime() >= now).length,
            };
            return [
                { label: "My assessments", value: summary.total, icon: ClipboardCheck, tone: "bg-brand/10 text-brand", to: "/faculty-assessments", hint: "View all my assessments" },
                { label: "Published", value: summary.published, icon: Clock3, tone: "bg-emerald-50 text-emerald-700", to: "/faculty-assessments?status=PUBLISHED", hint: "View published assessments" },
                { label: "Drafts", value: summary.drafts, icon: FileText, tone: "bg-amber-50 text-amber-700", to: "/faculty-assessments?status=DRAFT", hint: "View assessment drafts" },
                { label: "Available now", value: summary.open, icon: Users, tone: "bg-sky-50 text-sky-700", to: "/faculty-assessments?availability=OPEN", hint: "View assessments available now" },
            ];
        }

        const summary = {
            total: studentItems.length,
            open: studentItems.filter((item) => item.availability === "OPEN").length,
            upcoming: studentItems.filter((item) => item.availability === "UPCOMING").length,
            completed: studentItems.filter((item) => item.availability === "COMPLETED" || item.availability === "CLOSED").length,
        };
        return [
            { label: "All assessments", value: summary.total, icon: ClipboardCheck, tone: "bg-brand/10 text-brand", to: "/my-assessments?category=ALL", hint: "View all assigned assessments" },
            { label: "Available now", value: summary.open, icon: Clock3, tone: "bg-emerald-50 text-emerald-700", to: "/my-assessments?category=OPEN", hint: "View available assessments" },
            { label: "Upcoming", value: summary.upcoming, icon: CalendarClock, tone: "bg-amber-50 text-amber-700", to: "/my-assessments?category=UPCOMING", hint: "View upcoming assessments" },
            { label: "Completed / closed", value: summary.completed, icon: CheckCircle2, tone: "bg-sky-50 text-sky-700", to: "/my-assessments?category=CLOSED", hint: "View completed and closed assessments" },
        ];
    }, [isAdmin, isFaculty, adminItems, facultyItems, studentItems]);

    if (!isAdmin && !isFaculty && !isStudent) return null;

    return (
        <section className="rounded-2xl bg-white p-6 shadow-sm">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-xl font-semibold text-slate-800">Assessment Overview</h2>
                    <p className="mt-1 text-sm text-slate-500">
                        {isAdmin ? "A live snapshot of quizzes, exams and evaluation activity." : isFaculty ? "A live snapshot of assessments you manage across your assigned classes." : "A personal overview of quizzes and exams assigned to your enrolled class."}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button type="button" onClick={() => void load()} disabled={loading} aria-label="Refresh assessment overview" title="Refresh" className="rounded-lg p-2 text-slate-500 transition hover:bg-brand-soft hover:text-brand disabled:opacity-50">
                        <RefreshCw size={16} className={loading ? "animate-spin" : ""}/>
                    </button>
                    <Link to={isAdmin ? "/admin-assessments" : isFaculty ? "/faculty-assessments" : "/my-assessments"} className="rounded-lg px-3 py-1.5 text-sm font-medium text-brand transition hover:bg-brand/5">
                        {isAdmin ? "View assessments" : isFaculty ? "Manage assessments" : "View my assessments"}
                    </Link>
                </div>
            </div>
            {error ? (
                <div className="rounded-xl bg-rose-50 px-4 py-6 text-center">
                    <p className="text-sm text-rose-700">Assessment data couldn't be loaded.</p>
                    <button type="button" onClick={() => void load()} className="mt-2 text-sm font-semibold text-rose-700 hover:underline">Try again</button>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {cards.map((card) => {
                        const Icon = card.icon;
                        return (
                            <Link key={card.label} to={card.to} aria-label={`${card.hint}: ${loading ? "loading" : card.value}`}
                                className="group flex min-h-[104px] items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-4 transition hover:-translate-y-0.5 hover:border-brand/30 hover:bg-brand-soft/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${card.tone}`}><Icon size={20}/></span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-xs font-medium leading-snug text-slate-500">{card.label}</span>
                                    <span className="mt-1 block text-2xl font-bold tabular-nums text-slate-900">{loading ? "—" : card.value}</span>
                                </span>
                                <ArrowUpRight size={16} className="shrink-0 text-slate-300 transition group-hover:text-brand"/>
                            </Link>
                        );
                    })}
                </div>
            )}
        </section>
    );
}
