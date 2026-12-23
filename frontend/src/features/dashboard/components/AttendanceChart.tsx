import { useEffect, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { useAuth } from "../../../contexts/AuthContext";
import { getAttendanceDashboard, getFacultyWeeklyClassAttendance, type AttendanceChartPoint } from "../../faculty/services/facultyService";
import type { FacultyWeeklyClassAttendanceResponse } from "../../faculty/types/attendance";
import FacultyClassAttendanceModal from "./FacultyClassAttendanceModal";
import AdminAttendanceOverviewModal from "./AdminAttendanceOverviewModal";
import StudentAttendanceOverviewModal from "./StudentAttendanceOverviewModal";

export default function AttendanceChart() {
    const { hasRole } = useAuth();
    const isAdmin = hasRole("ROLE_ADMIN");
    const isFaculty = hasRole("ROLE_FACULTY");
    const isStudent = hasRole("ROLE_STUDENT");
    const [data, setData] = useState<AttendanceChartPoint[]>([]);
    const [expanded, setExpanded] = useState(false);
    const [loading, setLoading] = useState(true);
    const [classAttendanceOpen, setClassAttendanceOpen] = useState(false);
    const [classAttendance, setClassAttendance] = useState<FacultyWeeklyClassAttendanceResponse | null>(null);
    const [classAttendanceLoading, setClassAttendanceLoading] = useState(false);
    const [adminAttendanceOpen, setAdminAttendanceOpen] = useState(false);
    const [studentAttendanceOpen, setStudentAttendanceOpen] = useState(false);

    useEffect(() => {
        let active = true;
        getAttendanceDashboard()
            .then((response) => { if (active) setData(response.chart); })
            .catch((error) => {
                console.error("Failed to load attendance chart:", error);
                if (active) setData([]);
            })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, []);

    const handleViewClassAttendance = async () => {
        if (!isFaculty) return;
        if (classAttendance) {
            setClassAttendanceOpen(true);
            return;
        }
        setClassAttendanceLoading(true);
        try {
            const response = await getFacultyWeeklyClassAttendance();
            setClassAttendance(response);
            setClassAttendanceOpen(true);
        } catch (error) {
            console.error("Failed to load faculty class attendance:", error);
        } finally {
            setClassAttendanceLoading(false);
        }
    };

    let title = "My Attendance";
    let description = "Your attendance this week.";
    if (isAdmin) {
        title = "School Attendance";
        description = "Overall attendance across the school.";
    } else if (isFaculty) {
        title = "Class Attendance";
        description = "Attendance across your assigned classes.";
    }

    return (
        <>
            {expanded && <button type="button" aria-label="Close expanded attendance" onClick={() => setExpanded(false)} className="fixed inset-0 z-50 cursor-default bg-slate-950/40 backdrop-blur-sm" />}
            <div className={expanded
                ? "fixed inset-4 z-[60] flex flex-col overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl md:inset-8"
                : "flex h-full min-h-0 flex-col overflow-hidden rounded-2xl bg-white p-6 shadow-sm"
            }>
                <div className="mb-4 flex shrink-0 items-center justify-between gap-3">
                    <div>
                        <h2 className="text-xl font-semibold text-slate-800">{title}</h2>
                        <p className="mt-1 text-sm text-slate-500">{description}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                        <span className="text-sm text-slate-500">This Week</span>
                        <button type="button" onClick={() => setExpanded((value) => !value)} aria-label={expanded ? "Collapse attendance chart" : "Expand attendance chart"} title={expanded ? "Collapse" : "Expand"} className="rounded-lg p-2 text-slate-500 transition hover:bg-brand-soft hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                            {expanded ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
                        </button>
                    </div>
                </div>

                <div className={expanded ? "h-[min(68vh,680px)] shrink-0" : "min-h-0 flex-1"}>
                    {loading ? (
                        <div className="flex h-full items-center justify-center text-sm text-slate-500">Loading attendance...</div>
                    ) : data.length === 0 ? (
                        <div className="flex h-full items-center justify-center text-sm text-slate-500">No attendance data available.</div>
                    ) : (
                        <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                <XAxis dataKey="day" tickLine={false} axisLine={false} />
                                <YAxis domain={[0, 100]} tickLine={false} axisLine={false} tickFormatter={(value) => `${value}%`} />
                                <Tooltip formatter={(value) => value === null || value === undefined ? "No data" : `${value}%`} labelFormatter={(label) => `${label}`} />
                                <Line type="monotone" dataKey="attendance" stroke="var(--ev-primary)" strokeWidth={3} dot={{ r: 5 }} activeDot={{ r: 7 }} connectNulls />
                            </LineChart>
                        </ResponsiveContainer>
                    )}
                </div>

                {(isFaculty || isAdmin || isStudent) && (
                    <div className="mt-3 flex shrink-0 justify-end">
                        {isFaculty && (
                            <button type="button" onClick={handleViewClassAttendance} disabled={classAttendanceLoading} className="rounded-lg border border-brand/30 px-4 py-2 text-sm font-medium text-brand transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-60">
                                {classAttendanceLoading ? "Loading..." : "View Class Attendance"}
                            </button>
                        )}
                        {isAdmin && (
                            <button type="button" onClick={() => setAdminAttendanceOpen(true)} className="rounded-lg border border-brand/30 px-4 py-2 text-sm font-medium text-brand transition hover:bg-brand-soft">
                                View Attendance Breakdown
                            </button>
                        )}
                        {isStudent && (
                            <button type="button" onClick={() => setStudentAttendanceOpen(true)} className="rounded-lg border border-brand/30 px-4 py-2 text-sm font-medium text-brand transition hover:bg-brand-soft">
                                View My Attendance
                            </button>
                        )}
                    </div>
                )}
            </div>

            {isFaculty && classAttendance && (
                <FacultyClassAttendanceModal
                    open={classAttendanceOpen}
                    weekStart={classAttendance.weekStart}
                    weekEnd={classAttendance.weekEnd}
                    dailyAttendance={classAttendance.dailyAttendance}
                    classSummaries={classAttendance.classSummaries}
                    overallAverage={classAttendance.overallAverage}
                    onClose={() => setClassAttendanceOpen(false)}
                />
            )}
            {isAdmin && <AdminAttendanceOverviewModal open={adminAttendanceOpen} onClose={() => setAdminAttendanceOpen(false)} />}
            {isStudent && <StudentAttendanceOverviewModal open={studentAttendanceOpen} onClose={() => setStudentAttendanceOpen(false)} />}
        </>
    );
}
