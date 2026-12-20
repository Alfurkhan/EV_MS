import { useState } from "react";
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
                <div className="fixed right-0 top-1/2 z-40 -translate-y-1/2">
                    <div className="relative flex items-center">
                        {expanded && (
                            <div
                                className="mr-2 flex w-[76px] flex-col items-center gap-2 rounded-l-2xl border border-r-0 border-slate-200 bg-white/95 px-2 py-3 shadow-xl backdrop-blur-md"
                                aria-label="Admin quick actions"
                            >
                                <span className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 [writing-mode:vertical-rl]">
                                    Quick actions
                                </span>
                                {actions.map((action) => {
                                    const Icon = action.icon;
                                    return (
                                        <button
                                            key={action.title}
                                            type="button"
                                            onClick={action.run}
                                            title={action.title}
                                            aria-label={action.title}
                                            className="group flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 transition hover:bg-brand-soft hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                                        >
                                            <Icon size={19} />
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
                            className="flex h-14 w-7 items-center justify-center rounded-l-xl border border-r-0 border-slate-200 bg-white text-slate-600 shadow-lg transition hover:bg-brand-soft hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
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
