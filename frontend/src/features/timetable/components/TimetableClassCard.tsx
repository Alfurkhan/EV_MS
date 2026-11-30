import type { Timetable } from "../types/timetable";
import ScheduleActionsMenu from "./ScheduleActionsMenu";
import { CalendarDays, Clock3, DoorOpen, ExternalLink, Monitor, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface TimetableClassCardProps {
    timetable: Timetable;
    onView: () => void;
    onEdit: () => void;
    onToggleStatus: () => void;
    onDelete: () => void;
}

export default function TimetableClassCard({ timetable, onView, onEdit, onToggleStatus, onDelete }: TimetableClassCardProps) {
    const [hovered, setHovered] = useState(false);
    const [position, setPosition] = useState({ top: 0, left: 0 });
    const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const anchorRef = useRef<HTMLElement | null>(null);
    const viewerRef = useRef<HTMLDivElement | null>(null);
    const cancelHide = () => { if (hideTimer.current) clearTimeout(hideTimer.current); };
    const scheduleHide = () => { cancelHide(); hideTimer.current = setTimeout(() => setHovered(false), 140); };
    useEffect(() => () => cancelHide(), []);
    const isOnline = timetable.classType === "ONLINE";

    const formatTime = (time: string) => {
        const [hours, minutes] = time.split(":").map(Number);
        const date = new Date();
        date.setHours(hours, minutes, 0, 0);
        return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    };
    const formatDate = (value: string) => {
        if (!value) return "—";
        const date = new Date(`${value}T00:00:00`);
        if (Number.isNaN(date.getTime())) return value;
        return date.toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" });
    };
    const dateRange = !timetable.startDate && !timetable.endDate
        ? "No date range"
        : timetable.startDate === timetable.endDate
            ? formatDate(timetable.startDate)
            : `${formatDate(timetable.startDate)} – ${formatDate(timetable.endDate)}`;

    const openViewer = (element: HTMLElement) => {
        anchorRef.current = element;
        const rect = element.getBoundingClientRect();
        const width = Math.min(300, window.innerWidth - 20);
        const height = 225;
        let left = Math.min(rect.left, window.innerWidth - width - 10);
        left = Math.max(10, left);
        const spaceBelow = window.innerHeight - rect.bottom;
        const spaceAbove = rect.top;
        let top = spaceBelow >= height + 12 || spaceBelow >= spaceAbove
            ? rect.bottom + 6
            : rect.top - height - 6;
        top = Math.max(10, Math.min(top, window.innerHeight - height - 10));
        setPosition({ top, left });
        setHovered(true);
    };

    useEffect(() => {
        if (!hovered || !anchorRef.current || !viewerRef.current) return;
        const anchor = anchorRef.current.getBoundingClientRect();
        const viewerHeight = viewerRef.current.getBoundingClientRect().height;
        const margin = 10;
        const below = window.innerHeight - anchor.bottom;
        const above = anchor.top;
        let top = below >= viewerHeight + 8 ? anchor.bottom + 6 : above >= viewerHeight + 8 ? anchor.top - viewerHeight - 6 : below >= above ? anchor.bottom + 6 : anchor.top - viewerHeight - 6;
        top = Math.max(margin, Math.min(top, window.innerHeight - viewerHeight - margin));
        setPosition((current) => current.top === top ? current : { ...current, top });
    }, [hovered]);

    const viewer = hovered ? createPortal(
        <div ref={viewerRef} className="fixed z-[90] rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl" style={{ top: position.top, left: position.left, width: "min(300px, calc(100vw - 20px))" }} onMouseEnter={() => { cancelHide(); setHovered(true); }} onMouseLeave={scheduleHide}>
            <div className="mb-2 flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <p className="break-words text-sm font-bold text-slate-900">{timetable.subjectName}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{timetable.subjectCode}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${timetable.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{timetable.active ? "Active" : "Inactive"}</span>
            </div>
            <div className="space-y-2 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                <div className="flex items-start gap-2"><CalendarDays size={14} className="mt-0.5 shrink-0 text-brand" /><span>{dateRange}</span></div>
                <div className="flex items-start gap-2"><Clock3 size={14} className="mt-0.5 shrink-0 text-brand" /><span>{formatTime(timetable.startTime)} – {formatTime(timetable.endTime)}</span></div>
                <div className="flex items-start gap-2"><UserRound size={14} className="mt-0.5 shrink-0 text-slate-400" /><span className="break-words">Faculty: {timetable.facultyName}</span></div>
                <div className="flex items-start gap-2">{isOnline ? <Monitor size={14} className="mt-0.5 shrink-0 text-brand" /> : <DoorOpen size={14} className="mt-0.5 shrink-0 text-amber-600" />}<span>{isOnline ? "Online class" : `Offline · ${timetable.room || "No room assigned"}`}</span></div>
                {isOnline && <div className="flex items-start gap-2"><ExternalLink size={14} className="mt-0.5 shrink-0 text-slate-400" />{timetable.meetingLink ? <a href={timetable.meetingLink} target="_blank" rel="noopener noreferrer" className="break-all text-brand hover:underline" onClick={(event) => event.stopPropagation()}>Join meeting</a> : <span>No meeting link</span>}</div>}
            </div>
            <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-400">Click to view full schedule details</p>
        </div>, document.body
    ) : null;

    return <>
        <div role="button" tabIndex={0} aria-label={`${timetable.subjectName}, ${timetable.facultyName}. View details`} onClick={onView} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onView(); } }} onMouseEnter={(event) => openViewer(event.currentTarget)} onMouseLeave={scheduleHide} className={`group rounded-lg border px-3 py-2.5 shadow-sm cursor-pointer transition hover:border-brand/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${timetable.active ? "border-brand/15 bg-white" : "border-slate-200 bg-slate-50 opacity-75"}`}>
            <div className="flex items-start gap-1.5">
                <div className="min-w-0 flex-1">
                    <p className={`whitespace-normal break-normal text-[15px] font-bold leading-snug ${timetable.active ? "text-slate-900" : "text-slate-500"}`}>{timetable.subjectName}</p>
                    <p className="mt-0.5 break-words text-[11px] leading-snug text-slate-500">Faculty: {timetable.facultyName}</p>
                </div>
                <div className="shrink-0" onClick={(event) => event.stopPropagation()} onMouseEnter={() => { cancelHide(); setHovered(false); }}>
                    <ScheduleActionsMenu compact active={timetable.active} onView={onView} onEdit={onEdit} onToggleStatus={onToggleStatus} onDelete={onDelete} />
                </div>
            </div>
        </div>
        {viewer}
    </>;
}
