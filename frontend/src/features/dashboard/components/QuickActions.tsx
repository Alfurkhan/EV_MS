import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    UserPlus,
    GraduationCap,
    CalendarPlus,
    BookOpen,
    ClipboardList,
    Bell,
    Users,
    ClipboardCheck,
    ChevronLeft,
    ChevronRight,
    Megaphone,
    ClipboardCheck as AssessmentIcon,
} from "lucide-react";

import { useAuth } from "../../../contexts/AuthContext";
import AddStudentModal from "../../students/components/AddStudentModal";
import AddFacultyModal from "../../faculty/components/AddFacultyModal";

type QuickActionsProps = {
    onDataChanged?: () => void;
};

export default function QuickActions({ onDataChanged }: QuickActionsProps) {
    const { hasRole } = useAuth();
    const navigate = useNavigate();
    const isAdmin = hasRole("ROLE_ADMIN");
    const isFaculty = hasRole("ROLE_FACULTY");
    const isStudent = hasRole("ROLE_STUDENT");

    const [expanded, setExpanded] = useState(false);
    const [addStudentOpen, setAddStudentOpen] = useState(false);
    const [addFacultyOpen, setAddFacultyOpen] = useState(false);
    const railRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!expanded || !isAdmin) return;

        const handlePointerDown = (event: PointerEvent) => {
            if (event.target instanceof Node && !railRef.current?.contains(event.target)) {
                setExpanded(false);
            }
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") setExpanded(false);
        };

        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [expanded, isAdmin]);

    if (isAdmin) {
        const actions = [
            { title: "Add Student", icon: UserPlus, run: () => setAddStudentOpen(true) },
            { title: "Add Faculty", icon: GraduationCap, run: () => setAddFacultyOpen(true) },
            { title: "Announcements", icon: Megaphone, run: () => navigate("/announcements") },
            { title: "Timetable Requests", icon: CalendarPlus, run: () => navigate("/timetable?requests=open") },
            { title: "Manage Subjects", icon: BookOpen, run: () => navigate("/academic-management?tab=subjects") },
            { title: "Assessments", icon: AssessmentIcon, run: () => navigate("/admin-assessments") },
        ];

        return (
            <>
                <div ref={railRef} className="fixed right-0 top-1/2 z-40 -translate-y-1/2">
                    <div className="relative flex items-center">
                        {expanded && (
                            <div
                                className="mr-2 flex max-h-[calc(100vh-2rem)] w-52 flex-col gap-2 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl"
                                aria-label="Admin quick actions"
                            >
                                <div className="rounded-xl bg-brand px-4 py-3 text-white shadow-sm">
                                    <h2 className="text-sm font-bold leading-tight">Quick</h2>
                                    <h2 className="text-sm font-bold leading-tight">Actions</h2>
                                </div>
                                {actions.map((action) => {
                                    const Icon = action.icon;
                                    return (
                                        <button
                                            key={action.title}
                                            type="button"
                                            onClick={() => {
                                                action.run();
                                                setExpanded(false);
                                            }}
                                            aria-label={action.title}
                                            className="flex w-full items-center gap-3 rounded-xl border border-slate-100 bg-white p-2.5 text-left text-slate-700 shadow-sm transition hover:border-brand/30 hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                                        >
                                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
                                                <Icon size={18} />
                                            </span>
                                            <span className="text-xs font-semibold leading-snug">{action.title}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                        <button
                            type="button"
                            onClick={() => setExpanded((value) => !value)}
                            aria-label={expanded ? "Collapse quick actions" : "Expand quick actions"}
                            aria-expanded={expanded}
                            title={expanded ? "Collapse quick actions" : "Quick actions"}
                            className="flex h-14 w-8 items-center justify-center rounded-l-xl border border-r-0 border-slate-200 bg-white text-slate-600 shadow-lg transition hover:bg-brand-soft hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                        >
                            {expanded ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
                        </button>
                    </div>
                </div>

                <AddStudentModal
                    open={addStudentOpen}
                    onClose={() => setAddStudentOpen(false)}
                    onSuccess={() => onDataChanged?.()}
                />
                <AddFacultyModal
                    open={addFacultyOpen}
                    onClose={() => setAddFacultyOpen(false)}
                    onSuccess={() => onDataChanged?.()}
                />
            </>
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
            <div className="mb-5">
                <h2 className="text-xl font-semibold text-slate-800">Quick Actions</h2>
                <p className="mt-1 text-sm text-slate-500">Quickly access your frequently used features.</p>
            </div>
            <div className="grid grid-cols-2 gap-5 md:grid-cols-4">
                {actions.map((action) => {
                    const Icon = action.icon;
                    return (
                        <button
                            key={action.title}
                            type="button"
                            onClick={() => navigate(action.path)}
                            className="rounded-2xl bg-white p-6 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                        >
                            <Icon size={30} className="mx-auto text-brand" />
                            <p className="mt-4 font-medium text-slate-700">{action.title}</p>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
