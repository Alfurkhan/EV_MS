import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    UserPlus, GraduationCap, CalendarPlus, BookOpen, ClipboardList, Bell,
    Users, ClipboardCheck, ChevronLeft, ChevronRight, Megaphone, X,
} from "lucide-react";
import toast from "react-hot-toast";

import { useAuth } from "../../../contexts/AuthContext";
import AddStudentModal from "../../students/components/AddStudentModal";
import AddFacultyModal from "../../faculty/components/AddFacultyModal";
import AddSubjectModal from "../../courses/components/AddSubjectModal";
import AddScheduleModal from "../../timetable/components/AddScheduleModal";
import AdminAssessmentManagementPage from "../../assessments/pages/AdminAssessmentManagementPage";
import { createAnnouncement, publishAnnouncement } from "../../announcements/services/announcementService";
import type { AnnouncementRequest, Audience, Priority } from "../../announcements/services/announcementService";

type QuickActionsProps = { onDataChanged?: () => void };
const announcementDefaults: AnnouncementRequest = {
    title: "", message: "", audienceType: "ALL", academicYearId: null, gradeId: null,
    sectionId: null, gradeIds: [], targetScope: "CLASS", timetableAssignmentIds: [],
    priority: "NORMAL", scheduledAt: null, expiresAt: null,
};

function CreateAnnouncementModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
    const [title, setTitle] = useState("");
    const [message, setMessage] = useState("");
    const [audience, setAudience] = useState<Audience>("ALL");
    const [priority, setPriority] = useState<Priority>("NORMAL");
    const [saving, setSaving] = useState(false);

    const submit = async () => {
        if (!title.trim() || !message.trim()) {
            toast.error("Enter an announcement title and message.");
            return;
        }
        setSaving(true);
        try {
            const payload: AnnouncementRequest = { ...announcementDefaults, title: title.trim(), message: message.trim(), audienceType: audience, priority };
            const created = await createAnnouncement(payload);
            await publishAnnouncement(created.id);
            toast.success("Announcement published and notifications delivered.");
            onCreated();
            onClose();
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not create and publish the announcement.");
        } finally {
            setSaving(false);
        }
    };

    const field = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft";
    return (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose(); }}>
            <section role="dialog" aria-modal="true" aria-labelledby="quick-announcement-title" className="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl">
                <header className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                    <div><h2 id="quick-announcement-title" className="text-lg font-bold text-slate-900">Create Announcement</h2><p className="mt-1 text-xs text-slate-500">Publish a school-wide or role-specific update.</p></div>
                    <button type="button" onClick={onClose} disabled={saving} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18}/></button>
                </header>
                <div className="space-y-4 p-5">
                    <label className="block text-sm font-medium text-slate-700">Title<input className={field} maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Announcement title"/></label>
                    <label className="block text-sm font-medium text-slate-700">Message<textarea className={field} rows={5} maxLength={10000} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Write your announcement…"/></label>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block text-sm font-medium text-slate-700">Audience<select className={field} value={audience} onChange={(event) => setAudience(event.target.value as Audience)}><option value="ALL">All students and faculty</option><option value="STUDENTS">All students</option><option value="FACULTY">All faculty</option></select></label>
                        <label className="block text-sm font-medium text-slate-700">Priority<select className={field} value={priority} onChange={(event) => setPriority(event.target.value as Priority)}><option value="NORMAL">Normal</option><option value="IMPORTANT">Important</option><option value="URGENT">Urgent</option></select></label>
                    </div>
                    <p className="text-xs text-slate-500">This quick form publishes immediately. For class-specific targeting, attachments, drafts or scheduling, use the full Announcements page.</p>
                </div>
                <footer className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-4">
                    <button type="button" disabled={saving} onClick={onClose} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">Cancel</button>
                    <button type="button" disabled={saving} onClick={() => void submit()} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Publishing…" : "Publish announcement"}</button>
                </footer>
            </section>
        </div>
    );
}

export default function QuickActions({ onDataChanged }: QuickActionsProps) {
    const { hasRole } = useAuth();
    const navigate = useNavigate();
    const isAdmin = hasRole("ROLE_ADMIN");
    const isFaculty = hasRole("ROLE_FACULTY");
    const isStudent = hasRole("ROLE_STUDENT");

    const [expanded, setExpanded] = useState(false);
    const [addStudentOpen, setAddStudentOpen] = useState(false);
    const [addFacultyOpen, setAddFacultyOpen] = useState(false);
    const [addSubjectOpen, setAddSubjectOpen] = useState(false);
    const [addScheduleOpen, setAddScheduleOpen] = useState(false);
    const [announcementOpen, setAnnouncementOpen] = useState(false);
    const [assessmentOpen, setAssessmentOpen] = useState(false);
    const railRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!expanded || (!isAdmin && !isFaculty && !isStudent)) return;
        const handlePointerDown = (event: PointerEvent) => {
            if (event.target instanceof Node && !railRef.current?.contains(event.target)) setExpanded(false);
        };
        const handleKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setExpanded(false); };
        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [expanded, isAdmin, isFaculty, isStudent]);

    if (isAdmin) {
        const actions = [
            { title: "Add Student", icon: UserPlus, run: () => setAddStudentOpen(true) },
            { title: "Add Faculty", icon: GraduationCap, run: () => setAddFacultyOpen(true) },
            { title: "Create Announcement", icon: Megaphone, run: () => setAnnouncementOpen(true) },
            { title: "Add Timetable", icon: CalendarPlus, run: () => setAddScheduleOpen(true) },
            { title: "Add Subject", icon: BookOpen, run: () => setAddSubjectOpen(true) },
            { title: "Create Assessment", icon: ClipboardCheck, run: () => setAssessmentOpen(true) },
        ];
        const refresh = () => onDataChanged?.();

        return (
            <>
                <div ref={railRef} className="fixed right-0 top-1/2 z-40 -translate-y-1/2">
                    <div className="relative flex items-center">
                        {expanded && (
                            <div className="mr-2 flex max-h-[calc(100vh-2rem)] w-56 flex-col gap-2 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl" aria-label={isAdmin ? "Admin quick actions" : "Faculty quick actions"}>
                                <div className="whitespace-nowrap rounded-xl bg-brand px-3 py-3 text-center text-sm font-bold text-white shadow-sm">Quick Actions</div>
                                {actions.map((action) => {
                                    const Icon = action.icon;
                                    return (
                                        <button key={action.title} type="button" onClick={() => { action.run(); setExpanded(false); }} aria-label={action.title}
                                            className="flex w-full items-center gap-3 rounded-xl border border-slate-100 bg-white p-2.5 text-left text-slate-700 shadow-sm transition hover:border-brand/30 hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand"><Icon size={18}/></span>
                                            <span className="text-xs font-semibold leading-snug">{action.title}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                        <button type="button" onClick={() => setExpanded((value) => !value)} aria-label={expanded ? "Collapse quick actions" : "Expand quick actions"} aria-expanded={expanded}
                            title={expanded ? "Collapse quick actions" : "Quick actions"}
                            className="flex h-14 w-9 items-center justify-center rounded-l-xl border border-r-0 border-brand bg-brand text-white shadow-lg transition hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                            {expanded ? <ChevronRight size={18}/> : <ChevronLeft size={18}/>}
                        </button>
                    </div>
                </div>
                <AddStudentModal open={addStudentOpen} onClose={() => setAddStudentOpen(false)} onSuccess={refresh}/>
                <AddFacultyModal open={addFacultyOpen} onClose={() => setAddFacultyOpen(false)} onSuccess={refresh}/>
                {addSubjectOpen && <AddSubjectModal onClose={() => setAddSubjectOpen(false)} onCreated={() => { refresh(); setAddSubjectOpen(false); }}/>}
                <AddScheduleModal open={addScheduleOpen} onClose={() => setAddScheduleOpen(false)} onSuccess={() => { refresh(); setAddScheduleOpen(false); }}/>
                {announcementOpen && <CreateAnnouncementModal onClose={() => setAnnouncementOpen(false)} onCreated={refresh}/>}
                {assessmentOpen && <AdminAssessmentManagementPage onBack={() => { setAssessmentOpen(false); refresh(); }}/>}
            </>
        );
    }

    if (isFaculty) {
        const facultyActions = [
            { title: "Take Attendance", icon: ClipboardCheck, path: "/attendance" },
            { title: "Create Assignment", icon: ClipboardList, path: "/faculty-assignments?action=create" },
            { title: "Create Assessment", icon: BookOpen, path: "/faculty-assessments?action=create" },
            { title: "Create Subject", icon: BookOpen, path: "/courses?createSubjectRequest=true" },
        ];
        return (
            <div ref={railRef} className="fixed right-0 top-1/2 z-40 -translate-y-1/2">
                <div className="relative flex items-center">
                    {expanded && (
                        <div className="mr-2 flex max-h-[calc(100vh-2rem)] w-56 flex-col gap-2 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl" aria-label="Faculty quick actions">
                            <div className="whitespace-nowrap rounded-xl bg-brand px-3 py-3 text-center text-sm font-bold text-white shadow-sm">Quick Actions</div>
                            {facultyActions.map((action) => {
                                const Icon = action.icon;
                                return (
                                    <button key={action.title} type="button" onClick={() => { navigate(action.path); setExpanded(false); }} aria-label={action.title}
                                        className="flex w-full items-center gap-3 rounded-xl border border-slate-100 bg-white p-2.5 text-left text-slate-700 shadow-sm transition hover:border-brand/30 hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand"><Icon size={18}/></span>
                                        <span className="text-xs font-semibold leading-snug">{action.title}</span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                    <button type="button" onClick={() => setExpanded((value) => !value)} aria-label={expanded ? "Collapse quick actions" : "Expand quick actions"} aria-expanded={expanded}
                        title={expanded ? "Collapse quick actions" : "Quick actions"}
                        className="flex h-14 w-9 items-center justify-center rounded-l-xl border border-r-0 border-brand bg-brand text-white shadow-lg transition hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                        {expanded ? <ChevronRight size={18}/> : <ChevronLeft size={18}/>}
                    </button>
                </div>
            </div>
        );
    }

    if (isStudent) {
        const studentActions = [
            { title: "My Subjects", icon: BookOpen, path: "/my-subjects" },
            { title: "My Attendance", icon: CalendarPlus, path: "/attendance" },
            { title: "Assignments", icon: ClipboardList, path: "/my-assignments" },
            { title: "Assessments", icon: ClipboardCheck, path: "/my-assessments" },
            { title: "Notifications", icon: Bell, path: "/notifications" },
        ];
        return (
            <div ref={railRef} className="fixed right-0 top-1/2 z-40 -translate-y-1/2">
                <div className="relative flex items-center">
                    {expanded && (
                        <div className="mr-2 flex max-h-[calc(100vh-2rem)] w-56 flex-col gap-2 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl" aria-label="Student quick actions">
                            <div className="whitespace-nowrap rounded-xl bg-brand px-3 py-3 text-center text-sm font-bold text-white shadow-sm">Quick Actions</div>
                            {studentActions.map((action) => {
                                const Icon = action.icon;
                                return (
                                    <button key={action.title} type="button" onClick={() => { navigate(action.path); setExpanded(false); }} aria-label={action.title}
                                        className="flex w-full items-center gap-3 rounded-xl border border-slate-100 bg-white p-2.5 text-left text-slate-700 shadow-sm transition hover:border-brand/30 hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand"><Icon size={18}/></span>
                                        <span className="text-xs font-semibold leading-snug">{action.title}</span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                    <button type="button" onClick={() => setExpanded((value) => !value)} aria-label={expanded ? "Collapse quick actions" : "Expand quick actions"} aria-expanded={expanded}
                        title={expanded ? "Collapse quick actions" : "Quick actions"}
                        className="flex h-14 w-9 items-center justify-center rounded-l-xl border border-r-0 border-brand bg-brand text-white shadow-lg transition hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                        {expanded ? <ChevronRight size={18}/> : <ChevronLeft size={18}/>}
                    </button>
                </div>
            </div>
        );
    }

    const actions = isFaculty
        ? [
            { title: "Take Attendance", icon: ClipboardCheck, path: "/attendance" },
            { title: "My Students", icon: Users, path: "/my-students" },
            { title: "Create Assignment", icon: ClipboardList, path: "/faculty-assignments" },
            { title: "My Classes", icon: BookOpen, path: "/my-classes" },
        ]
        : isStudent
            ? [
                { title: "My Subjects", icon: BookOpen, path: "/my-subjects" },
                { title: "My Attendance", icon: CalendarPlus, path: "/attendance" },
                { title: "Assignments", icon: ClipboardList, path: "/my-assignments" },
                { title: "Notifications", icon: Bell, path: "/notifications" },
            ]
            : [];

    return (
        <div className="mt-8">
            <div className="mb-5"><h2 className="text-xl font-semibold text-slate-800">Quick Actions</h2><p className="mt-1 text-sm text-slate-500">Quickly access your frequently used features.</p></div>
            <div className="grid grid-cols-2 gap-5 md:grid-cols-4">
                {actions.map((action) => {
                    const Icon = action.icon;
                    return <button key={action.title} type="button" onClick={() => navigate(action.path)} className="rounded-2xl bg-white p-6 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"><Icon size={30} className="mx-auto text-brand"/><p className="mt-4 font-medium text-slate-700">{action.title}</p></button>;
                })}
            </div>
        </div>
    );
}
