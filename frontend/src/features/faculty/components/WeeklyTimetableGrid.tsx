import { useNavigate } from "react-router-dom";
import { BookOpen, CalendarDays, CheckCircle2, Clock3, ExternalLink, Monitor, PlayCircle, Square, ClipboardCheck, DoorOpen } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { FacultyClass } from "../types/facultyClass";

interface Props {
    classes: FacultyClass[];
    actionLoading: number | null;
    onStart: (item: FacultyClass) => void;
    onEnd: (item: FacultyClass) => void;
}

const DAYS = [
    ["MONDAY", "Monday"], ["TUESDAY", "Tuesday"], ["WEDNESDAY", "Wednesday"],
    ["THURSDAY", "Thursday"], ["FRIDAY", "Friday"], ["SATURDAY", "Saturday"], ["SUNDAY", "Sunday"],
];

function timeLabel(value: string) {
    const [hours, minutes] = value.split(":").map(Number);
    const date = new Date();
    date.setHours(hours, minutes, 0, 0);
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function dateLabel(value: string) {
    return new Date(value + "T00:00:00").toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
}

function minutesOfDay(value: string) {
    const [hours, minutes] = value.slice(0, 5).split(":").map(Number);
    return hours * 60 + minutes;
}

function formatMinute(value: number) {
    const normalized = ((value % 1440) + 1440) % 1440;
    return timeLabel(String(Math.floor(normalized / 60)).padStart(2, "0") + ":" + String(normalized % 60).padStart(2, "0"));
}

function ClassTile({ item, today, now, busy, onStart, onEnd }: {
    item: FacultyClass; today: string; now: Date; busy: boolean;
    onStart: (item: FacultyClass) => void; onEnd: (item: FacultyClass) => void;
}) {
    const navigate = useNavigate();
    const [detailsOpen, setDetailsOpen] = useState(false);
    const [position, setPosition] = useState({ top: 0, left: 0 });
    const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const anchorRef = useRef<HTMLElement | null>(null);
    const viewerRef = useRef<HTMLDivElement | null>(null);
    const cancelHide = () => { if (hideTimer.current) clearTimeout(hideTimer.current); };
    const scheduleHide = () => { cancelHide(); hideTimer.current = setTimeout(() => setDetailsOpen(false), 140); };
    useEffect(() => () => cancelHide(), []);

    const currentDay = DAYS[now.getDay() === 0 ? 6 : now.getDay() - 1][0];
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const startMinutes = minutesOfDay(item.scheduledStartTime);
    const endMinutes = minutesOfDay(item.scheduledEndTime);
    const allowedStartMinutes = startMinutes - 15;
    const isScheduledToday = item.dayOfWeek === currentDay && today >= item.startDate && today <= item.endDate;
    const canStart = isScheduledToday && item.status === "NOT_STARTED" && currentMinutes >= allowedStartMinutes && currentMinutes < endMinutes;
    const isTooEarly = isScheduledToday && item.status === "NOT_STARTED" && currentMinutes < allowedStartMinutes;
    const isStartWindowClosed = isScheduledToday && item.status === "NOT_STARTED" && currentMinutes >= endMinutes;
    const live = item.status === "IN_PROGRESS";
    const done = item.status === "COMPLETED";
    const online = item.classType === "ONLINE";

    const openDetails = (element: HTMLElement) => {
        anchorRef.current = element;
        const rect = element.getBoundingClientRect();
        const width = Math.min(300, window.innerWidth - 20);
        const left = Math.max(10, Math.min(rect.left, window.innerWidth - width - 10));
        const top = Math.min(rect.bottom + 6, window.innerHeight - 240);
        setPosition({ top: Math.max(10, top), left });
        setDetailsOpen(true);
    };

    useEffect(() => {
        if (!detailsOpen || !anchorRef.current || !viewerRef.current) return;
        const anchor = anchorRef.current.getBoundingClientRect();
        const panelHeight = viewerRef.current.getBoundingClientRect().height;
        const spaceBelow = window.innerHeight - anchor.bottom;
        const spaceAbove = anchor.top;
        const top = spaceBelow >= panelHeight + 8
            ? anchor.bottom + 6
            : spaceAbove >= panelHeight + 8
                ? anchor.top - panelHeight - 6
                : spaceBelow >= spaceAbove
                    ? anchor.bottom + 6
                    : anchor.top - panelHeight - 6;
        setPosition((current) => current.top === top ? current : {
            top: Math.max(10, Math.min(top, window.innerHeight - panelHeight - 10)),
            left: current.left,
        });
    }, [detailsOpen]);

    const viewer = detailsOpen ? createPortal(
        <div ref={viewerRef} className="fixed z-[90] w-[min(300px,calc(100vw-20px))] rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl" style={{ top: position.top, left: position.left }} onMouseEnter={() => { cancelHide(); setDetailsOpen(true); }} onMouseLeave={scheduleHide}>
            <div className="mb-2 flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <h3 className="break-words text-sm font-bold text-slate-900">{item.subjectName}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">{item.subjectCode}</p>
                </div>
                {live ? <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">In progress</span> : done ? <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">Completed</span> : canStart ? <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-semibold text-brand">Today</span> : null}
            </div>
            <div className="space-y-2 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                <div className="flex items-start gap-2"><BookOpen size={14} className="mt-0.5 shrink-0 text-brand"/><span>{item.gradeName} · Section {item.sectionName}</span></div>
                <div className="flex items-start gap-2"><Clock3 size={14} className="mt-0.5 shrink-0 text-brand"/><span>{timeLabel(item.scheduledStartTime)} – {timeLabel(item.scheduledEndTime)}</span></div>
                <div className="flex items-start gap-2">{online ? <Monitor size={14} className="mt-0.5 shrink-0 text-brand"/> : <DoorOpen size={14} className="mt-0.5 shrink-0 text-amber-600"/>}<span>{online ? "Online class" : item.room || "Room not assigned"}</span></div>
                <div className="flex items-start gap-2"><CalendarDays size={14} className="mt-0.5 shrink-0 text-slate-400"/><span>{dateLabel(item.startDate)} – {dateLabel(item.endDate)}</span></div>
                {item.notes && <p className="border-t border-slate-100 pt-2 text-[11px] leading-4 text-slate-500">{item.notes}</p>}
                {online && item.meetingLink && <a href={item.meetingLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"><ExternalLink size={12}/> Open meeting link</a>}
            </div>
            <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-400">Hover to view schedule details</p>
        </div>, document.body
    ) : null;

    return <>
        <article onMouseEnter={(event) => openDetails(event.currentTarget)} onMouseLeave={scheduleHide} className={`rounded-lg border px-3 py-2.5 shadow-sm transition hover:shadow-md ${live ? "border-red-200 bg-red-50/70" : done ? "border-emerald-200 bg-emerald-50/60" : canStart ? "border-brand/40 bg-brand-soft/70" : "border-slate-200 bg-white"}`}>
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                    <h3 className="whitespace-normal break-words text-[15px] font-bold leading-snug text-slate-800">{item.subjectName}</h3>
                    <p className="mt-1 flex items-center gap-1.5 text-[11px] leading-4 text-slate-600">
                        <Clock3 size={12} className="shrink-0 text-slate-400"/>
                        <span className="whitespace-normal">{timeLabel(item.scheduledStartTime)} – {timeLabel(item.scheduledEndTime)}</span>
                    </p>
                    <p className="mt-1 break-words text-[11px] leading-4 text-slate-500">{item.gradeName} · Section {item.sectionName}</p>
                </div>
                {live ? <span className="shrink-0 rounded-full bg-red-100 px-2 py-1 text-[10px] font-semibold text-red-700">Live</span> : done ? <CheckCircle2 size={15} className="shrink-0 text-emerald-600"/> : canStart ? <span className="shrink-0 rounded-full bg-brand-soft px-2 py-1 text-[10px] font-semibold text-brand">Ready</span> : isTooEarly ? <span className="shrink-0 rounded-full bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-700">Opens {formatMinute(allowedStartMinutes)}</span> : isStartWindowClosed ? <span className="shrink-0 rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-500">Closed</span> : null}
            </div>
            {live && <div className="mt-2 flex gap-1.5">
                <button type="button" onClick={() => navigate(`/attendance?sessionId=${item.sessionId}`)} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-brand/30 bg-brand-soft px-2 py-1.5 text-xs font-semibold text-brand hover:bg-brand-soft/70"><ClipboardCheck size={13}/> Attendance</button>
                <button type="button" disabled={busy} onClick={() => onEnd(item)} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-red-600 px-2 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"><Square size={12}/> End</button>
            </div>}
            {item.status === "NOT_STARTED" && <div className="mt-2 space-y-1.5">
                <button type="button" disabled={!canStart || busy} onClick={() => onStart(item)} className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-brand px-2 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-brand-hover disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none"><PlayCircle size={14}/> Start Class</button>
                {!canStart && <p className="text-center text-[10px] leading-4 text-slate-500">{!isScheduledToday ? `Available on ${item.dayOfWeek?.toLowerCase() ?? "the scheduled day"}` : isTooEarly ? `Available from ${formatMinute(allowedStartMinutes)}` : "Start window has closed"}</p>}
            </div>}
        </article>
        {viewer}
    </>;
}

export default function WeeklyTimetableGrid({ classes, actionLoading, onStart, onEnd }: Props) {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 30_000);
        return () => clearInterval(timer);
    }, []);
    const today = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
    const todayKey = DAYS[now.getDay() === 0 ? 6 : now.getDay()-1][0];
    const slots = [...new Set(classes.map(item => item.scheduledStartTime.slice(0,5)))].sort();

    return <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <header className="flex flex-col gap-1 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div><h2 className="font-bold text-slate-800">Weekly teaching timetable</h2><p className="text-sm text-slate-500">Approved classes organized by weekday and start time.</p></div>
            <span className="text-xs font-medium text-slate-500">{classes.length} assigned {classes.length === 1 ? "class" : "classes"}</span>
        </header>
        <div className="overflow-x-auto"><div className="min-w-[1660px]">
            <div className="grid grid-cols-[76px_repeat(7,minmax(226px,1fr))] border-b border-slate-200 bg-slate-50">
                <div className="flex items-center justify-center border-r border-slate-200 px-2 py-4 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Time</div>
                {DAYS.map(([key,label]) => {
                    const count = classes.filter(item => item.dayOfWeek === key).length;
                    return <div key={key} className={`border-r border-slate-200 px-2 py-3 text-center last:border-r-0 ${key === todayKey ? "bg-brand-soft" : ""}`}>
                        <p className={`text-xs font-bold ${key === todayKey ? "text-brand" : "text-slate-700"}`}>{label}</p>
                        <p className="mt-1 text-[10px] text-slate-400">{count ? `${count} ${count === 1 ? "class" : "classes"}` : "No classes"}</p>
                    </div>;
                })}
            </div>
            {slots.length === 0 ? <div className="p-12 text-center text-sm text-slate-500">No scheduled time slots found.</div> : slots.map(slot => <div key={slot} className="grid grid-cols-[76px_repeat(7,minmax(0,1fr))] border-b border-slate-100 last:border-b-0">
                <div className="flex items-start justify-center border-r border-slate-200 bg-slate-50 px-1 py-4 text-center text-xs font-semibold text-slate-500">{timeLabel(slot)} – {timeLabel(classes.filter(item => item.scheduledStartTime.slice(0,5) === slot).map(item => item.scheduledEndTime).sort().slice(-1)[0] || slot)}</div>
                {DAYS.map(([key]) => {
                    const items = classes.filter(item => item.dayOfWeek === key && item.scheduledStartTime.slice(0,5) === slot).sort((a,b) => a.scheduledStartTime.localeCompare(b.scheduledStartTime));
                    return <div key={key} className={`min-h-28 border-r border-slate-100 p-2 last:border-r-0 ${key === todayKey ? "bg-brand-soft/30" : ""}`}>
                        <div className="space-y-1.5">{items.map(item => <ClassTile key={item.timetableId} item={item} today={today} now={now} busy={actionLoading === item.timetableId || (item.sessionId !== null && actionLoading === item.sessionId)} onStart={onStart} onEnd={onEnd}/>)}</div>
                    </div>;
                })}
            </div>)}
        </div></div>
        <footer className="flex flex-wrap items-center gap-4 border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-brand/40"/> Today's eligible class</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-red-200"/> In progress</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-200"/> Completed</span>
            <span className="ml-auto text-slate-400">Scroll horizontally to view all weekdays</span>
        </footer>
    </section>;
}
