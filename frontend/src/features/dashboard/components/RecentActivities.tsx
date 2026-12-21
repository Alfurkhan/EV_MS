import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Maximize2, Minimize2 } from "lucide-react";
import { getRecentActivities } from "../services/activityFeedService";
import type { ActivityFeedItem } from "../services/activityFeedService";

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
    const [activities, setActivities] = useState<ActivityFeedItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);\n    const [expanded, setExpanded] = useState(false);

    const loadActivities = useCallback(async () => {
        setLoading(true);
        setError(false);
        try {
            setActivities(await getRecentActivities());
        } catch {
            setError(true);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadActivities();
    }, [loadActivities]);

    return (
        <section className="h-full rounded-2xl bg-white p-6 shadow-sm">
            <div className="mb-6 flex items-start justify-between gap-3">
                <div>
                    <h2 className="text-xl font-semibold text-slate-800">Recent Activities</h2>
                    <p className="mt-1 text-sm text-slate-500">Meaningful updates across your school workspace.</p>
                </div>
                <button
                    type="button"
                    onClick={() => void loadActivities()}
                    disabled={loading}
                    className="rounded-lg px-3 py-1.5 text-sm font-medium text-brand transition hover:bg-brand/5 disabled:opacity-50"
                >
                    Refresh
                </button>
            </div>

            {loading ? (
                <div className="space-y-4" aria-label="Loading recent activities">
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
                <div className="max-h-[28rem] space-y-5 overflow-y-auto pr-1">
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
    );
}
