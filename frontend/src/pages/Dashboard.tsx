import { useState } from "react";
import WelcomeBanner from "../features/dashboard/components/WelcomeBanner";
import StatsGrid from "../features/dashboard/components/StatsGrid";
import AttendanceChart from "../features/dashboard/components/AttendanceChart";
import AdministrativeAttention from "../features/dashboard/components/AdministrativeAttention";
import RecentActivities from "../features/dashboard/components/RecentActivities";
import Announcements from "../features/dashboard/components/Announcements";
import AssessmentOverview from "../features/dashboard/components/AssessmentOverview";
import QuickActions from "../features/dashboard/components/QuickActions";
import MyAcademicDetails from "../features/dashboard/components/MyAcademicDetails";
import FacultyTodayClasses from "../features/dashboard/components/FacultyTodayClasses";

import { useAuth } from "../contexts/AuthContext";

export default function Dashboard() {
    const { user } = useAuth();
    const [dashboardRefreshKey, setDashboardRefreshKey] = useState(0);

    const isAdmin = user?.roles.includes("ROLE_ADMIN");
    const isStudent = user?.roles.includes("ROLE_STUDENT");
    const isFaculty = user?.roles.includes("ROLE_FACULTY");

    return (
        <div className="space-y-8">
            <WelcomeBanner />
            <StatsGrid key={dashboardRefreshKey} />
            {isAdmin && <AdministrativeAttention />}

            {isStudent && <MyAcademicDetails />}
            {isFaculty && <FacultyTodayClasses />}

            {isAdmin || isFaculty ? (
                <>
                    <div className="grid grid-cols-1 gap-6 xl:h-[560px] xl:min-h-0 xl:grid-cols-2 xl:items-stretch">
                        <AttendanceChart />
                        <RecentActivities />
                    </div>
                    <AssessmentOverview />
                    {isFaculty && <Announcements />}
                </>
            ) : (
                <div className="grid grid-cols-1 gap-8 xl:grid-cols-3">
                    <div className="xl:col-span-2">
                        <AttendanceChart />
                    </div>
                    <div className="space-y-8">
                        <RecentActivities />
                        <Announcements />
                    </div>
                </div>
            )}

            <QuickActions onDataChanged={() => setDashboardRefreshKey((value) => value + 1)} />
        </div>
    );
}
