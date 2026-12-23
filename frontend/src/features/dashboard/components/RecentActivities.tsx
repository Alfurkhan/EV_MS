import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Maximize2, Minimize2 } from "lucide-react";
import { getRecentActivities } from "../services/activityFeedService";
import type { ActivityFeedItem } from "../services/activityFeedService";
import { useAuth } from "../../../contexts/AuthContext";

function formatTimeAgo(value: string): string {
    const timestamp = new Date(value).getTime();
    if (!Number.isFinite(timestamp)) return "Recently";
    const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
    if (seconds < 60) return "Just now";
    if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)} hr ago`;
    if (seconds < 604800) return `${Math.floor(seconds / 86400)} days ago`;
    return new Date(value).toLocaleDateString();
}

export default function RecentActivities() {
    const { hasRole } = useAuth();
    const isFaculty = hasRole("ROLE_FACULTY");
    const isStudent = hasRole("ROLE_STUDENT");
    const subtitle = isFaculty
        ? "Your teaching activity and updates relevant to your assigned classes."
        : isStudent
            ? "Your recent academic activity and updates."
            : "Meaningful updates across your school workspace.";
    const [activities, setActivities] = useState<ActivityFeedItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [expanded, setExpanded] = useState(false);

    const loadActivities = useCallback(async (silent = false) => {
        if (!silent) setLoading(true);
        setError(false);
        try {
            const response = await getRecentActivities();
            const studentEventTypes = new Set(["ATTENDANCE_UPDATED", "STUDENT_ASSIGNMENT_SUBMITTED", "STUDENT_ASSESSMENT_STARTED", "STUDENT_ASSESSMENT_SUBMITTED", "STUDENT_ASSESSMENT_AUTO_SUBMITTED"]);
            setActivities(isStudent ? response.filter((item) => studentEventTypes.has(item.eventType)) : response);
        } catch {
            setError(true);
        } finally {
            setLoading(false);
        }
    }, [isStudent]);

    useEffect(() => {
        void loadActivities();

        // Activity feed has no push channel yet, so keep it fresh with
        // lightweight polling and refresh immediately when the tab returns.
        const intervalId = window.setInterval(() => {
            if (document.visibilityState === "visible") {
                void loadActivities(true);
            }
        }, 15000);

        const handleVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                void loadActivities(true);
            }
        };

        const handleActivityUpdate = () => { void loadActivities(true); };
        window.addEventListener("focus", handleVisibilityChange);
        document.addEventListener("visibilitychange", handleVisibilityChange);
        window.addEventListener("ev:activity-feed-refresh", handleActivityUpdate);

        return () => {
            window.clearInterval(intervalId);
            window.removeEventListener("focus", handleVisibilityChange);
            document.removeEventListener("visibilitychange", handleVisibilityChange);
            window.removeEventListener("ev:activity-feed-refresh", handleActivityUpdate);
        };
    }, [loadActivities]);

    return (
        <>
        {expanded && <button type="button" aria-label="Close expanded recent activities" onClick={() => setExpanded(false)} className="fixed inset-0 z-50 cursor-default bg-slate-950/40 backdrop-blur-sm" />}
        <section className={expanded ? "fixed inset-4 z-[60] flex flex-col overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl md:inset-8" : "flex h-full min-h-0 flex-col overflow-hidden rounded-2xl bg-white p-6 shadow-sm"}>
            <div className="mb-5 flex shrink-0 items-start justify-between gap-3">
                <div>
                    <h2 className="text-xl font-semibold text-slate-800">Recent Activities</h2>
                    <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
                </div>
                <div className="flex items-center gap-1">
                <button type="button" onClick={() => setExpanded((value) => !value)} aria-label={expanded ? "Collapse recent activities" : "Expand recent activities"} title={expanded ? "Collapse" : "Expand"} className="rounded-lg p-2 text-slate-500 transition hover:bg-brand-soft hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                    {expanded ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
                </button>
                <button
                    type="button"
                    onClick={() => void loadActivities()}
                    disabled={loading}
                    className="rounded-lg px-3 py-1.5 text-sm font-medium text-brand transition hover:bg-brand/5 disabled:opacity-50"
                >
                    Refresh
                </button>
                </div>
            </div>

            {loading ? (
                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto" aria-label="Loading recent activities">
                    {[1, 2, 3].map((item) => (
                        <div key={item} className="animate-pulse border-l-2 border-slate-200 pl-4">
                            <div className="h-4 w-3/4 rounded bg-slate-100" />
                            <div className="mt-2 h-3 w-1/3 rounded bg-slate-100" />
                        </div>
                    ))}
                </div>
            ) : error ? (
                <div className="rounded-xl bg-rose-50 px-4 py-5 text-center">
                    <p className="text-sm text-rose-700">Activities couldn't be loaded.</p>
                    <button type="button" onClick={() => void loadActivities()} className="mt-2 text-sm font-semibold text-rose-700 hover:underline">
                        Try again
                    </button>
                </div>
            ) : activities.length === 0 ? (
                <div className="flex min-h-36 flex-col items-center justify-center text-center">
                    <p className="text-sm font-medium text-slate-600">No recent activities yet</p>
                    <p className="mt-1 text-xs text-slate-400">Meaningful updates will appear here as they happen.</p>
                </div>
            ) : (
                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
                    {activities.map((item) => {
                        const content = (
                            <>
                                <p className="font-medium text-slate-700">{item.title}</p>
                                <p className="mt-1 text-sm leading-relaxed text-slate-500">{item.description}</p>
                                <p className="mt-2 text-xs text-slate-400">
                                    {item.actorName} · {formatTimeAgo(item.occurredAt)}
                                </p>
                            </>
                        );
                        return item.targetUrl ? (
                            <Link key={item.id} to={item.targetUrl} className="block border-l-2 border-brand/70 pl-4 transition hover:border-brand hover:bg-slate-50/70">
                                {content}
                            </Link>
                        ) : (
                            <div key={item.id} className="border-l-2 border-brand/70 pl-4">
                                {content}
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
        </>
    );
}
