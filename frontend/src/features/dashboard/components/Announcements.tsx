import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getAnnouncements } from "../../announcements/services/announcementService";
import type { Announcement } from "../../announcements/services/announcementService";

function formatPublishedDate(value: string | null): string {
    if (!value) return "Recently published";
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "Recently published";
    return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function isCurrentAnnouncement(item: Announcement, now: number): boolean {
    if (item.status !== "PUBLISHED") return false;
    if (!item.expiresAt) return true;
    const expiry = new Date(item.expiresAt).getTime();
    return !Number.isFinite(expiry) || expiry >= now;
}

const priorityStyles: Record<Announcement["priority"], string> = {
    NORMAL: "bg-slate-100 text-slate-600",
    IMPORTANT: "bg-amber-50 text-amber-700",
    URGENT: "bg-rose-50 text-rose-700",
};

export default function Announcements() {
    const [items, setItems] = useState<Announcement[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);

    const loadAnnouncements = useCallback(async () => {
        setLoading(true);
        setError(false);
        try {
            const response = await getAnnouncements();
            const now = Date.now();
            const current = response
                .filter((item) => isCurrentAnnouncement(item, now))
                .sort((a, b) => {
                    const aTime = new Date(a.publishedAt ?? a.updatedAt).getTime();
                    const bTime = new Date(b.publishedAt ?? b.updatedAt).getTime();
                    return bTime - aTime;
                });
            setItems(current.slice(0, 4));
        } catch {
            setError(true);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadAnnouncements();
    }, [loadAnnouncements]);

    return (
        <section className="rounded-2xl bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-start justify-between gap-3">
                <div>
                    <h2 className="text-xl font-semibold text-slate-800">Announcements</h2>
                    <p className="mt-1 text-sm text-slate-500">Latest published school updates.</p>
                </div>
                <Link to="/announcements" className="shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium text-brand transition hover:bg-brand/5">
                    View all
                </Link>
            </div>

            {loading ? (
                <div className="space-y-4" aria-label="Loading announcements">
                    {[1, 2, 3].map((item) => (
                        <div key={item} className="animate-pulse border-b border-slate-100 pb-4 last:border-0">
                            <div className="h-4 w-3/4 rounded bg-slate-100" />
                            <div className="mt-2 h-3 w-full rounded bg-slate-100" />
                            <div className="mt-2 h-3 w-1/3 rounded bg-slate-100" />
                        </div>
                    ))}
                </div>
            ) : error ? (
                <div className="rounded-xl bg-rose-50 px-4 py-5 text-center">
                    <p className="text-sm text-rose-700">Announcements couldn't be loaded.</p>
                    <button type="button" onClick={() => void loadAnnouncements()} className="mt-2 text-sm font-semibold text-rose-700 hover:underline">
                        Try again
                    </button>
                </div>
            ) : items.length === 0 ? (
                <div className="flex min-h-32 flex-col items-center justify-center text-center">
                    <p className="text-sm font-medium text-slate-600">No active announcements</p>
                    <p className="mt-1 text-xs text-slate-400">Published updates will appear here.</p>
                </div>
            ) : (
                <div className="space-y-4">
                    {items.map((item) => (
                        <Link
                            key={item.id}
                            to="/announcements"
                            className="block border-b border-slate-100 pb-4 last:border-0 last:pb-0 hover:bg-slate-50/70"
                        >
                            <div className="flex flex-wrap items-center gap-2">
                                <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">{item.title}</h3>
                                {item.priority !== "NORMAL" && (
                                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${priorityStyles[item.priority]}`}>
                                        {item.priority}
                                    </span>
                                )}
                                {!item.readAt && (
                                    <span className="h-2 w-2 rounded-full bg-brand" title="Unread announcement" aria-label="Unread" />
                                )}
                            </div>
                            <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-slate-500">{item.message}</p>
                            <p className="mt-2 text-xs text-slate-400">{formatPublishedDate(item.publishedAt)} · {item.authorName}</p>
                        </Link>
                    ))}
                </div>
            )}
        </section>
    );
}
