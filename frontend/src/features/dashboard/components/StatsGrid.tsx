import { useEffect, useState } from "react";
import {
    Users,
    GraduationCap,
    BookOpen,
    CalendarCheck,
    ClipboardList,
    ClipboardCheck,
    School,
} from "lucide-react";

import StatsCard from "./StatsCard";
import { useAuth } from "../../../contexts/AuthContext";
import {
    getMyClassesToday,
    getAttendanceDashboard,
    getFaculties,
} from "../../faculty/services/facultyService";
import type { AttendancePeriod } from "../../faculty/services/facultyService";
import { getMyStudentsCount } from "../../academic/services/studentEnrollmentService";
import {
    getMySubjects,
    getMyStudentSubjects,
    getAllSubjects,
} from "../../courses/services/subjectService";
import { getStudents } from "../../students/services/studentService";
import {
    getStudentAssignments,
    getStudentAssignmentSubmissions,
} from "../../assignments/services/assignmentService";
import { getStudentAssessments } from "../../assessments/services/studentAssessmentService";

export default function StatsGrid() {
    const { hasRole } = useAuth();
    const isAdmin = hasRole("ROLE_ADMIN");
    const isFaculty = hasRole("ROLE_FACULTY");
    const isStudent = hasRole("ROLE_STUDENT");

    const [adminStudentCount, setAdminStudentCount] = useState<number | null>(null);
    const [adminFacultyCount, setAdminFacultyCount] = useState<number | null>(null);
    const [adminSubjectCount, setAdminSubjectCount] = useState<number | null>(null);
    const [facultyClassCount, setFacultyClassCount] = useState<number | null>(null);
    const [facultyStudentCount, setFacultyStudentCount] = useState<number | null>(null);
    const [facultyCourseCount, setFacultyCourseCount] = useState<number | null>(null);
    const [studentSubjectCount, setStudentSubjectCount] = useState<number | null>(null);
    const [studentAssignmentCount, setStudentAssignmentCount] = useState<number | null>(null);
    const [studentAssessmentCount, setStudentAssessmentCount] = useState<number | null>(null);
    const [attendancePercentage, setAttendancePercentage] = useState<number | null>(null);
    const [attendancePeriod, setAttendancePeriod] = useState<AttendancePeriod>("ALL_TIME");
    const [attendancePeriodLabel, setAttendancePeriodLabel] = useState("All Time");

    useEffect(() => {
        let cancelled = false;

        const update = <T,>(setter: (value: T | null) => void, value: T) => {
            if (!cancelled) setter(value);
        };

        const load = async () => {
            if (isAdmin) {
                const [students, faculties, subjects] = await Promise.allSettled([
                    getStudents(),
                    getFaculties(),
                    getAllSubjects(),
                ]);

                if (students.status === "fulfilled") {
                    update(setAdminStudentCount, students.value.filter(item => item.accountEnabled).length);
                } else {
                    console.error("Failed to load active student count:", students.reason);
                }

                if (faculties.status === "fulfilled") {
                    update(setAdminFacultyCount, faculties.value.filter(item => item.accountEnabled).length);
                } else {
                    console.error("Failed to load active faculty count:", faculties.reason);
                }

                if (subjects.status === "fulfilled") {
                    update(setAdminSubjectCount, subjects.value.filter(item => item.active).length);
                } else {
                    console.error("Failed to load active subject count:", subjects.reason);
                }
            }

            if (isFaculty && !isAdmin) {
                const [classes, subjects, students] = await Promise.allSettled([
                    getMyClassesToday(),
                    getMySubjects(),
                    getMyStudentsCount(),
                ]);

                if (classes.status === "fulfilled") {
                    update(setFacultyClassCount, classes.value.filter(item => item.status !== "CANCELLED").length);
                } else {
                    console.error("Failed to load faculty class count:", classes.reason);
                }

                if (subjects.status === "fulfilled") {
                    update(setFacultyCourseCount, subjects.value.filter(item => item.active).length);
                } else {
                    console.error("Failed to load faculty subject count:", subjects.reason);
                }

                if (students.status === "fulfilled") {
                    update(setFacultyStudentCount, students.value);
                } else {
                    console.error("Failed to load faculty student count:", students.reason);
                }
            }

            if (isStudent && !isAdmin) {
                const [subjects, assignments, submissions, assessments] = await Promise.allSettled([
                    getMyStudentSubjects(),
                    getStudentAssignments(),
                    getStudentAssignmentSubmissions(),
                    getStudentAssessments(),
                ]);

                if (subjects.status === "fulfilled") {
                    update(setStudentSubjectCount, subjects.value.filter(item => item.active).length);
                } else {
                    console.error("Failed to load student subject count:", subjects.reason);
                }

                if (assignments.status === "fulfilled" && submissions.status === "fulfilled") {
                    const submittedIds = new Set(submissions.value.map(item => item.assignmentId));
                    const pending = assignments.value.filter(item =>
                        item.status === "PUBLISHED" && !submittedIds.has(item.id)
                    ).length;
                    update(setStudentAssignmentCount, pending);
                } else {
                    console.error("Failed to load pending assignment count:", assignments.status === "rejected" ? assignments.reason : submissions.status === "rejected" ? submissions.reason : undefined);
                }

                if (assessments.status === "fulfilled") {
                    update(setStudentAssessmentCount, assessments.value.length);
                } else {
                    console.error("Failed to load student assessment count:", assessments.reason);
                }
            }

        };

        void load();
        return () => {
            cancelled = true;
        };
    }, [isAdmin, isFaculty, isStudent]);

    useEffect(() => {
        let cancelled = false;

        const loadAttendance = async () => {
            try {
                const attendance = await getAttendanceDashboard(
                    isAdmin ? attendancePeriod : undefined
                );
                if (cancelled) return;

                const percentage = isAdmin
                    ? attendance.periodPercentage
                    : isStudent
                        ? attendance.overallPercentage
                        : attendance.todayPercentage;

                setAttendancePercentage(percentage);
                if (isAdmin) {
                    setAttendancePeriodLabel(attendance.periodLabel);
                }
            } catch (error) {
                if (!cancelled) {
                    console.error("Failed to load dashboard attendance:", error);
                    setAttendancePercentage(null);
                }
            }
        };

        void loadAttendance();
        return () => {
            cancelled = true;
        };
    }, [isAdmin, isFaculty, isStudent, attendancePeriod]);

    const display = (value: number | null) => value === null ? "—" : value.toLocaleString();

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
            {isAdmin && (
                <>
                    <StatsCard title="Active Students" value={display(adminStudentCount)} subtitle="Enabled student accounts" icon={Users} color="text-brand" bg="bg-brand-soft" border="border-brand" />
                    <StatsCard title="Active Faculty" value={display(adminFacultyCount)} subtitle="Enabled faculty accounts" icon={GraduationCap} color="text-green-600" bg="bg-green-100" border="border-green-600" />
                    <StatsCard title="Active Subjects" value={display(adminSubjectCount)} subtitle="Available across the school" icon={BookOpen} color="text-orange-600" bg="bg-orange-100" border="border-orange-600" />
                    <div className="rounded-2xl border-t-4 bg-white p-6 shadow-sm transition-all duration-300 hover:shadow-lg" style={{ borderTopColor: "var(--ev-primary)" }}>
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="text-sm text-gray-500">Attendance</p>
                                <h2 className="mt-2 text-3xl font-bold">{attendancePercentage === null ? "—" : `${attendancePercentage}%`}</h2>
                                <p className="mt-2 text-sm text-gray-400">{attendancePeriodLabel}</p>
                            </div>
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: "var(--ev-primary-soft)" }}>
                                <CalendarCheck className="h-7 w-7" style={{ color: "var(--ev-primary)" }} />
                            </div>
                        </div>
                        <label className="mt-4 block">
                            <span className="sr-only">Attendance reporting period</span>
                            <select
                                value={attendancePeriod}
                                onChange={(event) => setAttendancePeriod(event.target.value as AttendancePeriod)}
                                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-[var(--ev-primary)] focus:ring-2 focus:ring-[var(--ev-primary-soft)]"
                            >
                                <option value="TODAY">Today</option>
                                <option value="THIS_WEEK">This Week</option>
                                <option value="THIS_MONTH">This Month</option>
                                <option value="ACADEMIC_YEAR">This Academic Year</option>
                                <option value="ALL_TIME">All Time</option>
                            </select>
                        </label>
                    </div>
                </>
            )}

            {isFaculty && !isAdmin && (
                <>
                    <StatsCard title="My Classes" value={display(facultyClassCount)} subtitle="Scheduled today" icon={School} color="text-brand" bg="bg-brand-soft" border="border-brand" />
                    <StatsCard title="My Students" value={display(facultyStudentCount)} subtitle="Across your authorized classes" icon={Users} color="text-green-600" bg="bg-green-100" border="border-green-600" />
                    <StatsCard title="My Subjects" value={display(facultyCourseCount)} subtitle="Active assigned subjects" icon={BookOpen} color="text-orange-600" bg="bg-orange-100" border="border-orange-600" />
                    <StatsCard title="Attendance" value={attendancePercentage === null ? "—" : `${attendancePercentage}%`} subtitle="Today's class attendance" icon={CalendarCheck} color="text-purple-600" bg="bg-purple-100" border="border-purple-600" />
                </>
            )}

            {isStudent && !isAdmin && (
                <>
                    <StatsCard title="My Subjects" value={display(studentSubjectCount)} subtitle="Active subjects in your enrollment" icon={BookOpen} color="text-brand" bg="bg-brand-soft" border="border-brand" />
                    <StatsCard title="My Attendance" value={attendancePercentage === null ? "—" : `${attendancePercentage}%`} subtitle="Overall attendance" icon={CalendarCheck} color="text-green-600" bg="bg-green-100" border="border-green-600" />
                    <StatsCard title="Assignments" value={display(studentAssignmentCount)} subtitle="Published and not yet submitted" icon={ClipboardList} color="text-orange-600" bg="bg-orange-100" border="border-orange-600" />
                    <StatsCard title="Assessments" value={display(studentAssessmentCount)} subtitle="Assigned quizzes and exams" icon={ClipboardCheck} color="text-purple-600" bg="bg-purple-100" border="border-purple-600" />
                </>
            )}
        </div>
    );
}
