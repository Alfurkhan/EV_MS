import {
    AlertCircle,
    CalendarDays,
    Check,
    ClipboardCheck,
    Filter,
    List,
    Plus,
    RefreshCw,
    Search,
    X,
} from "lucide-react";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { useTimetable } from "../hooks/useTimetable";

import AddScheduleModal from "../components/AddScheduleModal";
import DeleteScheduleModal from "../components/DeleteScheduleModal";
import EditScheduleModal from "../components/EditScheduleModal";
import ScheduleActionsMenu from "../components/ScheduleActionsMenu";
import ScheduleDetailsModal from "../components/ScheduleDetailsModal";
import ConfirmDialog from "../../../components/ConfirmDialog";
import TimetableGrid from "../components/TimetableGrid";

import {
    approveTimetable,
    disableTimetable,
    enableTimetable,
    getPendingTimetableApprovals,
    rejectTimetable,
} from "../services/timetableService";

import type { Timetable } from "../types/timetable";

import Toast from "../../../components/common/Toast";
import ContextualReportButton from "../../reports/components/ContextualReportButton";

type ViewMode = "timetable" | "list";
type ClassTypeFilter = "ALL" | "ONLINE" | "OFFLINE";

export default function TimetablePage() {
    const [searchParams] = useSearchParams();
    const {
        timetables,
        loading,
        error,
        refresh,
    } = useTimetable();

    const [viewMode, setViewMode] =
        useState<ViewMode>("timetable");

    const [search, setSearch] = useState("");

    const [academicYearFilter, setAcademicYearFilter] =
        useState("ALL");

    const [gradeFilter, setGradeFilter] =
        useState("ALL");

    const [sectionFilter, setSectionFilter] =
        useState("ALL");

    const [facultyFilter, setFacultyFilter] =
        useState("ALL");

    const [classTypeFilter, setClassTypeFilter] =
        useState<ClassTypeFilter>("ALL");

    const [statusFilter, setStatusFilter] =
        useState("ALL");

    const [filtersOpen, setFiltersOpen] =
        useState(false);

    const [addScheduleOpen, setAddScheduleOpen] =
        useState(false);

    const [editScheduleOpen, setEditScheduleOpen] =
        useState(false);

    const [deleteScheduleOpen, setDeleteScheduleOpen] =
        useState(false);

    const [selectedTimetable, setSelectedTimetable] =
        useState<Timetable | null>(null);

    const [detailsOpen, setDetailsOpen] =
        useState(false);

    const [toast, setToast] = useState<{
        type: "success" | "error";
        message: string;
    } | null>(null);
    const [pendingRequests, setPendingRequests] = useState<Timetable[]>([]);
    const [requestsOpen, setRequestsOpen] = useState(() => searchParams.get("requests") === "open");
    const [requestsLoading, setRequestsLoading] = useState(false);
    const [rejectCandidate, setRejectCandidate] = useState<Timetable | null>(null);
    const [rejectionReason, setRejectionReason] = useState("");
    const [rejecting, setRejecting] = useState(false);

    const refreshPendingRequests = async () => {
        setRequestsLoading(true);
        try {
            setPendingRequests(await getPendingTimetableApprovals());
        } catch (error) {
            console.error("Failed to load timetable requests:", error);
            setToast({ type: "error", message: "Could not load faculty timetable requests. Please try again." });
        } finally {
            setRequestsLoading(false);
        }
    };

    useEffect(() => {
        void refreshPendingRequests();
    }, []);

    const handleApproveRequest = async (item: Timetable) => {
        try {
            await approveTimetable(item.id);
            setToast({ type: "success", message: "Faculty class schedule approved and published." });
            await Promise.all([refreshPendingRequests(), refresh()]);
        } catch (error) {
            const response = typeof error === "object" && error !== null && "response" in error
                ? (error as { response?: { data?: { message?: string } } }).response
                : undefined;
            setToast({ type: "error", message: response?.data?.message ?? "Could not approve this request. Check for timetable conflicts." });
        }
    };

    const handleRejectRequest = (item: Timetable) => {
        setRejectCandidate(item);
        setRejectionReason("");
    };

    const confirmRejectRequest = async () => {
        if (!rejectCandidate || !rejectionReason.trim()) return;
        setRejecting(true);
        try {
            await rejectTimetable(rejectCandidate.id, rejectionReason.trim());
            setToast({ type: "success", message: "Faculty class schedule rejected." });
            setRejectCandidate(null);
            setRejectionReason("");
            await refreshPendingRequests();
        } catch (error) {
            const response = typeof error === "object" && error !== null && "response" in error
                ? (error as { response?: { data?: { message?: string } } }).response
                : undefined;
            setToast({ type: "error", message: response?.data?.message ?? "Could not reject this request. Please try again." });
        } finally {
            setRejecting(false);
        }
    };

    const academicYears = useMemo(() => {
        return Array.from(
            new Map(
                timetables.map((item) => [
                    item.academicYearId,
                    item.academicYearName,
                ])
            ).entries()
        );
    }, [timetables]);

    const grades = useMemo(() => {
        const filtered =
            academicYearFilter === "ALL"
                ? timetables
                : timetables.filter(
                    (item) =>
                        String(item.academicYearId) ===
                        academicYearFilter
                );

        return Array.from(
            new Map(
                filtered.map((item) => [
                    item.gradeId,
                    item.gradeName,
                ])
            ).entries()
        );
    }, [timetables, academicYearFilter]);

    const sections = useMemo(() => {
        const filtered = timetables.filter((item) => {
            const academicYearMatches =
                academicYearFilter === "ALL" ||
                String(item.academicYearId) ===
                academicYearFilter;

            const gradeMatches =
                gradeFilter === "ALL" ||
                String(item.gradeId) === gradeFilter;

            return academicYearMatches && gradeMatches;
        });

        return Array.from(
            new Map(
                filtered.map((item) => [
                    item.sectionId,
                    item.sectionName,
                ])
            ).entries()
        );
    }, [
        timetables,
        academicYearFilter,
        gradeFilter,
    ]);

    const faculties = useMemo(() => {
        return Array.from(
            new Map(
                timetables.map((item) => [
                    item.facultyId,
                    item.facultyName,
                ])
            ).entries()
        );
    }, [timetables]);

    const filteredTimetables = useMemo(() => {
        const query = search.trim().toLowerCase();

        return timetables.filter((item) => {
            const searchableValues = [
                item.academicYearName,
                item.gradeName,
                item.sectionName,
                item.subjectName,
                item.subjectCode,
                item.facultyName,
                item.facultyEmail,
                item.dayOfWeek,
                item.startDate,
                item.endDate,
                item.classType,
                item.room,
                item.meetingLink,
                item.notes,
            ];

            const searchMatches =
                !query ||
                searchableValues
                    .filter(Boolean)
                    .some((value) =>
                        value!.toLowerCase().includes(query)
                    );

            const academicYearMatches =
                academicYearFilter === "ALL" ||
                String(item.academicYearId) ===
                academicYearFilter;

            const gradeMatches =
                gradeFilter === "ALL" ||
                String(item.gradeId) === gradeFilter;

            const sectionMatches =
                sectionFilter === "ALL" ||
                String(item.sectionId) ===
                sectionFilter;

            const facultyMatches =
                facultyFilter === "ALL" ||
                String(item.facultyId) ===
                facultyFilter;

            const classTypeMatches =
                classTypeFilter === "ALL" ||
                item.classType === classTypeFilter;

            const statusMatches =
                statusFilter === "ALL" ||
                (statusFilter === "ACTIVE" &&
                    item.active) ||
                (statusFilter === "INACTIVE" &&
                    !item.active);

            return (
                searchMatches &&
                academicYearMatches &&
                gradeMatches &&
                sectionMatches &&
                facultyMatches &&
                classTypeMatches &&
                statusMatches
            );
        });
    }, [
        timetables,
        search,
        academicYearFilter,
        gradeFilter,
        sectionFilter,
        facultyFilter,
        classTypeFilter,
        statusFilter,
    ]);

    const activeFilterCount = [
        academicYearFilter,
        gradeFilter,
        sectionFilter,
        facultyFilter,
        classTypeFilter,
        statusFilter,
    ].filter((value) => value !== "ALL").length;

    const clearFilters = () => {
        setAcademicYearFilter("ALL");
        setGradeFilter("ALL");
        setSectionFilter("ALL");
        setFacultyFilter("ALL");
        setClassTypeFilter("ALL");
        setStatusFilter("ALL");
    };

    const handleScheduleCreated = async () => {
        setAddScheduleOpen(false);

        await refresh();

        setToast({
            type: "success",
            message: "Schedule created successfully.",
        });
    };

    const handleScheduleUpdated = async () => {
        setEditScheduleOpen(false);
        setSelectedTimetable(null);

        await refresh();

        setToast({
            type: "success",
            message: "Schedule updated successfully.",
        });
    };

    const handleScheduleDeleted = async () => {
        setDeleteScheduleOpen(false);
        setSelectedTimetable(null);

        await refresh();

        setToast({
            type: "success",
            message: "Schedule deleted successfully.",
        });
    };

    const handleAcademicYearChange = (
        value: string
    ) => {
        setAcademicYearFilter(value);
        setGradeFilter("ALL");
        setSectionFilter("ALL");
    };

    const handleGradeChange = (value: string) => {
        setGradeFilter(value);
        setSectionFilter("ALL");
    };

    const handleViewSchedule = (
        timetable: Timetable
    ) => {
        setSelectedTimetable(timetable);
        setDetailsOpen(true);
    };

    const handleEditSchedule = (
        timetable: Timetable
    ) => {
        setSelectedTimetable(timetable);
        setEditScheduleOpen(true);
    };

    const handleToggleScheduleStatus = async (
        timetable: Timetable
    ) => {
        try {
            if (timetable.active) {
                await disableTimetable(timetable.id);

                setToast({
                    type: "success",
                    message: "Schedule disabled successfully.",
                });
            } else {
                await enableTimetable(timetable.id);

                setToast({
                    type: "success",
                    message: "Schedule enabled successfully.",
                });
            }

            await refresh();
        } catch (err) {
            console.error(
                "Failed to update schedule status:",
                err
            );

            let message =
                "Failed to update schedule status. Please try again.";

            if (
                typeof err === "object" &&
                err !== null &&
                "response" in err
            ) {
                const response = (
                    err as {
                        response?: {
                            data?: {
                                message?: string;
                            };
                        };
                    }
                ).response;

                if (response?.data?.message) {
                    message = response.data.message;
                }
            }

            setToast({
                type: "error",
                message,
            });
        }
    };

    const handleDeleteSchedule = (
        timetable: Timetable
    ) => {
        setSelectedTimetable(timetable);
        setDeleteScheduleOpen(true);
    };

    const formatDate = (value: string) => {
        if (!value) {
            return "—";
        }

        const date = new Date(`${value}T00:00:00`);

        if (Number.isNaN(date.getTime())) {
            return value;
        }

        return date.toLocaleDateString([], {
            day: "2-digit",
            month: "short",
            year: "numeric",
        });
    };

    const formatDateRange = (
        startDate: string,
        endDate: string
    ) => {
        if (!startDate && !endDate) {
            return "—";
        }

        if (startDate === endDate) {
            return formatDate(startDate);
        }

        return `${formatDate(startDate)} – ${formatDate(endDate)}`;
    };

    const formatTime = (time: string) => {
        const [hours, minutes] = time
            .split(":")
            .map(Number);

        const date = new Date();

        date.setHours(hours, minutes, 0, 0);

        return date.toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
        });
    };

    return (
        <div className="min-h-full bg-slate-50 p-6">
            {/* Header */}
            <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                    <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft text-brand">
                            <CalendarDays size={22} />
                        </div>

                        <div>
                            <h1 className="text-2xl font-bold text-slate-900">
                                Timetable
                            </h1>

                            <p className="text-sm text-slate-500">
                                Manage class schedules, date ranges, and faculty assignments
                            </p>
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            setRequestsOpen((current) => !current);
                            if (!requestsOpen) void refreshPendingRequests();
                        }}
                        className={`relative inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium shadow-sm transition ${requestsOpen ? "border-brand/20 bg-brand-soft text-brand" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}
                    >
                        <ClipboardCheck size={17} />
                        Requests
                        {pendingRequests.length > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1.5 text-[11px] font-bold text-white">{pendingRequests.length}</span>}
                    </button>
                    <button
                        type="button"
                        onClick={() =>
                            setAddScheduleOpen(true)
                        }
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-brand-hover"
                    >
                        <Plus size={17} />
                        Add Schedule
                    </button>

                    <button
                        type="button"
                        onClick={() =>
                            setFiltersOpen(
                                (current) => !current
                            )
                        }
                        className={`relative inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium shadow-sm transition ${
    filtersOpen ||
    activeFilterCount > 0
        ? "border-brand/20 bg-brand-soft text-brand"
        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
}`}
                    >
                        <Filter size={17} />
                        Filters

                        {activeFilterCount > 0 && (
                            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-[11px] font-bold text-white">
                                {activeFilterCount}
                            </span>
                        )}
                    </button>

                    <button
                        type="button"
                        onClick={() => void refresh()}
                        disabled={loading}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        <RefreshCw
                            size={17}
                            className={
                                loading
                                    ? "animate-spin"
                                    : ""
                            }
                        />

                        Refresh
                    </button>
                </div>
            </div>

            {/* Faculty timetable approval requests */}
            {requestsOpen && (
                <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="text-base font-semibold text-slate-900">Faculty schedule requests</h2>
                            <p className="mt-1 text-sm text-slate-500">Review submitted class schedules. Approved schedules become available to students.</p>
                        </div>
                        <button type="button" onClick={() => void refreshPendingRequests()} disabled={requestsLoading} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">
                            {requestsLoading ? "Refreshing…" : "Refresh requests"}
                        </button>
                    </div>
                    {requestsLoading ? <p className="py-8 text-center text-sm text-slate-500">Loading faculty requests…</p> :
                        pendingRequests.length === 0 ? <div className="rounded-xl bg-slate-50 px-5 py-10 text-center">
                            <ClipboardCheck className="mx-auto text-slate-400" size={28} />
                            <h3 className="mt-3 font-semibold text-slate-800">No pending requests</h3>
                            <p className="mt-1 text-sm text-slate-500">New faculty-submitted class schedules will appear here for review.</p>
                        </div> :
                        <div className="space-y-3">{pendingRequests.map(item => (
                            <article key={item.id} className="rounded-xl border border-slate-200 p-4">
                                <div className="flex flex-wrap items-start justify-between gap-4">
                                    <div className="min-w-0">
                                        <h3 className="font-semibold text-slate-900">{item.subjectName} <span className="font-normal text-slate-500">({item.subjectCode})</span></h3>
                                        <p className="mt-1 text-sm text-slate-600">{item.facultyName} · Grade {item.gradeName}, Section {item.sectionName} · {item.academicYearName}</p>
                                        <p className="text-sm text-slate-600">{item.dayOfWeek}, {item.startTime}–{item.endTime} · {formatDateRange(item.startDate, item.endDate)}</p>
                                        <p className="text-sm text-slate-600">{item.classType === "ONLINE" ? item.meetingLink : item.room}</p>
                                        {item.notes && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-500">Notes: {item.notes}</p>}
                                    </div>
                                    <div className="flex shrink-0 gap-2">
                                        <button type="button" onClick={() => void handleApproveRequest(item)} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"><Check size={15} />Approve</button>
                                        <button type="button" onClick={() => void handleRejectRequest(item)} className="rounded-lg border border-rose-200 px-3.5 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50">Reject</button>
                                    </div>
                                </div>
                            </article>
                        ))}</div>}
                </section>
            )}

            {/* Search */}
            <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="relative">
                    <Search
                        size={18}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />

                    <input
                        type="text"
                        value={search}
                        onChange={(event) =>
                            setSearch(event.target.value)
                        }
                        placeholder="Search by subject, faculty, date, class type, room, meeting link..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-10 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand-soft"
                    />

                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch("")}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-600"
                        >
                            <X size={17} />
                        </button>
                    )}
                </div>
            </div>

            {/* Filters */}
            {filtersOpen && (
                <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="mb-4 flex items-center justify-between">
                        <div>
                            <h2 className="text-sm font-semibold text-slate-900">
                                Filter timetable
                            </h2>

                            <p className="mt-0.5 text-xs text-slate-500">
                                Narrow down schedules by academic details,
                                faculty, class type, or status.
                            </p>
                        </div>

                        {activeFilterCount > 0 && (
                            <button
                                type="button"
                                onClick={clearFilters}
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-brand transition hover:text-brand"
                            >
                                <X size={14} />
                                Clear filters
                            </button>
                        )}
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-6">
                        {/* Academic Year */}
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-slate-600">
                                Academic Year
                            </label>

                            <select
                                value={academicYearFilter}
                                onChange={(event) =>
                                    handleAcademicYearChange(
                                        event.target.value
                                    )
                                }
                                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-soft"
                            >
                                <option value="ALL">
                                    All Academic Years
                                </option>

                                {academicYears.map(
                                    ([id, name]) => (
                                        <option
                                            key={id}
                                            value={id}
                                        >
                                            {name}
                                        </option>
                                    )
                                )}
                            </select>
                        </div>

                        {/* Grade */}
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-slate-600">
                                Grade
                            </label>

                            <select
                                value={gradeFilter}
                                onChange={(event) =>
                                    handleGradeChange(
                                        event.target.value
                                    )
                                }
                                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-soft"
                            >
                                <option value="ALL">
                                    All Grades
                                </option>

                                {grades.map(
                                    ([id, name]) => (
                                        <option
                                            key={id}
                                            value={id}
                                        >
                                            {name}
                                        </option>
                                    )
                                )}
                            </select>
                        </div>

                        {/* Section */}
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-slate-600">
                                Section
                            </label>

                            <select
                                value={sectionFilter}
                                onChange={(event) =>
                                    setSectionFilter(
                                        event.target.value
                                    )
                                }
                                disabled={
                                    sections.length === 0
                                }
                                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-soft disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
                            >
                                <option value="ALL">
                                    All Sections
                                </option>

                                {sections.map(
                                    ([id, name]) => (
                                        <option
                                            key={id}
                                            value={id}
                                        >
                                            Section {name}
                                        </option>
                                    )
                                )}
                            </select>
                        </div>

                        {/* Faculty */}
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-slate-600">
                                Faculty
                            </label>

                            <select
                                value={facultyFilter}
                                onChange={(event) =>
                                    setFacultyFilter(
                                        event.target.value
                                    )
                                }
                                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-soft"
                            >
                                <option value="ALL">
                                    All Faculty
                                </option>

                                {faculties.map(
                                    ([id, name]) => (
                                        <option
                                            key={id}
                                            value={id}
                                        >
                                            {name}
                                        </option>
                                    )
                                )}
                            </select>
                        </div>

                        {/* Class Type */}
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-slate-600">
                                Class Type
                            </label>

                            <select
                                value={classTypeFilter}
                                onChange={(event) =>
                                    setClassTypeFilter(
                                        event.target.value as ClassTypeFilter
                                    )
                                }
                                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-soft"
                            >
                                <option value="ALL">
                                    All Types
                                </option>

                                <option value="OFFLINE">
                                    Offline
                                </option>

                                <option value="ONLINE">
                                    Online
                                </option>
                            </select>
                        </div>

                        {/* Status */}
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-slate-600">
                                Status
                            </label>

                            <select
                                value={statusFilter}
                                onChange={(event) =>
                                    setStatusFilter(
                                        event.target.value
                                    )
                                }
                                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-soft"
                            >
                                <option value="ALL">
                                    All Status
                                </option>

                                <option value="ACTIVE">
                                    Active
                                </option>

                                <option value="INACTIVE">
                                    Inactive
                                </option>
                            </select>
                        </div>
                    </div>
                </div>
            )}

            {/* View Toggle */}
            {!loading && !error && (
                <div className="mb-5 flex items-center justify-between">
                    <div>
                        <p className="text-sm font-semibold text-slate-800">
                            {viewMode === "timetable"
                                ? "Weekly Timetable"
                                : "Schedule List"}
                        </p>

                        <p className="mt-0.5 text-xs text-slate-500">
                            {viewMode === "timetable"
                                ? "View active classes across the school week."
                                : "View and manage individual timetable records."}
                        </p>
                    </div>

                    <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
                        <button
                            type="button"
                            onClick={() =>
                                setViewMode("timetable")
                            }
                            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
    viewMode === "timetable"
        ? "bg-brand text-white shadow-sm"
        : "text-slate-600 hover:bg-slate-50"
}`}
                        >
                            <CalendarDays size={16} />
                            Timetable
                        </button>

                        <button
                            type="button"
                            onClick={() =>
                                setViewMode("list")
                            }
                            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
    viewMode === "list"
        ? "bg-brand text-white shadow-sm"
        : "text-slate-600 hover:bg-slate-50"
}`}
                        >
                            <List size={16} />
                            List
                        </button>
                    </div>
                </div>
            )}

            {/* Loading */}
            {loading && (
                <div className="flex min-h-[300px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
                    <div className="flex items-center gap-3 text-sm text-slate-500">
                        <RefreshCw
                            size={20}
                            className="animate-spin"
                        />
                        Loading timetable...
                    </div>
                </div>
            )}

            {/* Error */}
            {!loading && error && (
                <div className="flex min-h-[300px] flex-col items-center justify-center rounded-2xl border border-red-200 bg-white px-6 text-center">
                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
                        <AlertCircle size={24} />
                    </div>

                    <h2 className="text-base font-semibold text-slate-900">
                        Unable to load timetable
                    </h2>

                    <p className="mt-1 max-w-md text-sm text-slate-500">
                        {error}
                    </p>

                    <button
                        type="button"
                        onClick={() => void refresh()}
                        className="mt-4 inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-medium text-white transition hover:bg-brand-hover"
                    >
                        <RefreshCw size={16} />
                        Try Again
                    </button>
                </div>
            )}

            {/* Timetable View */}
            {!loading &&
                !error &&
                viewMode === "timetable" && (
                    <TimetableGrid
                        timetables={filteredTimetables}
                        onView={handleViewSchedule}
                        onEdit={handleEditSchedule}
                        onToggleStatus={(timetable) =>
                            void handleToggleScheduleStatus(timetable)
                        }
                        onDelete={handleDeleteSchedule}
                    />
                )}

            {/* List View - Empty */}
            {!loading &&
                !error &&
                viewMode === "list" &&
                filteredTimetables.length === 0 && (
                    <div className="flex min-h-[300px] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 text-center">
                        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                            <CalendarDays size={24} />
                        </div>

                        <h2 className="text-base font-semibold text-slate-900">
                            {search ||
                            activeFilterCount > 0
                                ? "No timetable entries found"
                                : "No timetable entries yet"}
                        </h2>

                        <p className="mt-1 max-w-md text-sm text-slate-500">
                            {search ||
                            activeFilterCount > 0
                                ? "Try changing your search or filters."
                                : "Create a schedule to start managing the school's timetable."}
                        </p>

                        {(search ||
                            activeFilterCount > 0) && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSearch("");
                                    clearFilters();
                                }}
                                className="mt-4 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50"
                            >
                                <X size={16} />
                                Reset
                            </button>
                        )}
                    </div>
                )}

            {/* List Table */}
            {!loading &&
                !error &&
                viewMode === "list" &&
                filteredTimetables.length > 0 && (
                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[1350px] text-left">
                                <thead className="border-b border-slate-200 bg-slate-50">
                                <tr>
                                    <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wide text-slate-500">
                                        Schedule
                                    </th>

                                    <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wide text-slate-500">
                                        Class
                                    </th>

                                    <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wide text-slate-500">
                                        Subject
                                    </th>

                                    <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wide text-slate-500">
                                        Faculty
                                    </th>

                                    <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wide text-slate-500">
                                        Mode
                                    </th>

                                    <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wide text-slate-500">
                                        Location / Link
                                    </th>

                                    <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wide text-slate-500">
                                        Status
                                    </th>

                                    <th className="px-5 py-4 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">
                                        Actions
                                    </th>
                                </tr>
                                </thead>

                                <tbody className="divide-y divide-slate-100">
                                {filteredTimetables.map(
                                    (item) => (
                                        <tr
                                            key={item.id}
                                            className="transition hover:bg-slate-50"
                                        >
                                            <td className="px-5 py-4">
                                                <div className="flex items-start gap-3">
                                                    <div className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                                                        <CalendarDays size={17} />
                                                    </div>

                                                    <div>
                                                        <p className="font-medium text-slate-900">
                                                            {item.dayOfWeek}
                                                        </p>

                                                        <p className="mt-0.5 text-sm text-slate-500">
                                                            {formatTime(
                                                                item.startTime
                                                            )}
                                                            {" – "}
                                                            {formatTime(
                                                                item.endTime
                                                            )}
                                                        </p>

                                                        <p className="mt-1 text-xs text-slate-400">
                                                            {formatDateRange(
                                                                item.startDate,
                                                                item.endDate
                                                            )}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="px-5 py-4">
                                                <p className="font-medium text-slate-900">
                                                    {item.gradeName}
                                                </p>

                                                <p className="mt-0.5 text-sm text-slate-500">
                                                    Section{" "}
                                                    {item.sectionName}
                                                </p>

                                                <p className="mt-0.5 text-xs text-slate-400">
                                                    {item.academicYearName}
                                                </p>
                                            </td>

                                            <td className="px-5 py-4">
                                                <p className="font-medium text-slate-900">
                                                    {item.subjectName}
                                                </p>

                                                <p className="mt-0.5 text-xs text-slate-500">
                                                    {item.subjectCode}
                                                </p>
                                            </td>

                                            <td className="px-5 py-4">
                                                <p className="font-medium text-slate-900">
                                                    {item.facultyName}
                                                </p>

                                                <p className="mt-0.5 text-xs text-slate-500">
                                                    {item.facultyEmail}
                                                </p>
                                            </td>

                                            <td className="px-5 py-4">
                                                {item.classType ===
                                                "ONLINE" ? (
                                                    <span className="inline-flex rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand">
                                                        Online
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                                                        Offline
                                                    </span>
                                                )}
                                            </td>

                                            <td className="px-5 py-4">
                                                {item.classType === "ONLINE" ? (
                                                    item.meetingLink ? (
                                                        <a
                                                            href={item.meetingLink}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="block max-w-[220px] truncate text-sm font-medium text-brand hover:text-brand hover:underline"
                                                            title={item.meetingLink}
                                                        >
                                                            Join online class
                                                        </a>
                                                    ) : (
                                                        <span className="text-sm text-slate-500">
                                                            No meeting link
                                                        </span>
                                                    )
                                                ) : (
                                                    <span className="text-sm text-slate-700">
                                                        {item.room || "No room"}
                                                    </span>
                                                )}
                                            </td>

                                            <td className="px-5 py-4">
                                                {item.active ? (
                                                    <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                                                        Active
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                                                        Inactive
                                                    </span>
                                                )}
                                            </td>

                                            <td className="px-5 py-4 text-right">
                                                <ScheduleActionsMenu
                                                    active={
                                                        item.active
                                                    }
                                                    onView={() =>
                                                        handleViewSchedule(
                                                            item
                                                        )
                                                    }
                                                    onEdit={() =>
                                                        handleEditSchedule(
                                                            item
                                                        )
                                                    }
                                                    onToggleStatus={() =>
                                                        void handleToggleScheduleStatus(
                                                            item
                                                        )
                                                    }
                                                    onDelete={() =>
                                                        handleDeleteSchedule(
                                                            item
                                                        )
                                                    }
                                                />
                                            </td>
                                        </tr>
                                    )
                                )}
                                </tbody>
                            </table>
                        </div>

                        <div className="border-t border-slate-200 px-5 py-3">
                            <p className="text-xs text-slate-500">
                                Showing{" "}
                                <span className="font-semibold text-slate-700">
                                    {filteredTimetables.length}
                                </span>{" "}
                                of{" "}
                                <span className="font-semibold text-slate-700">
                                    {timetables.length}
                                </span>{" "}
                                timetable{" "}
                                {timetables.length === 1
                                    ? "entry"
                                    : "entries"}
                            </p>
                        </div>
                    </div>
                )}

            <ContextualReportButton report="timetable" />

            {/* Toast */}
            {toast && (
                <Toast
                    type={toast.type}
                    message={toast.message}
                    onClose={() =>
                        setToast(null)
                    }
                />
            )}

            {/* Add Schedule Modal */}
            <AddScheduleModal
                open={addScheduleOpen}
                onClose={() =>
                    setAddScheduleOpen(false)
                }
                onSuccess={() =>
                    void handleScheduleCreated()
                }
            />

            {/* Edit Schedule Modal */}
            <EditScheduleModal
                open={editScheduleOpen}
                timetable={selectedTimetable}
                onClose={() => {
                    setEditScheduleOpen(false);
                    setSelectedTimetable(null);
                }}
                onSuccess={() =>
                    void handleScheduleUpdated()
                }
            />

            {/* Delete Schedule Modal */}
            <DeleteScheduleModal
                open={deleteScheduleOpen}
                timetable={selectedTimetable}
                onClose={() => {
                    setDeleteScheduleOpen(false);
                    setSelectedTimetable(null);
                }}
                onSuccess={() =>
                    void handleScheduleDeleted()
                }
            />

            {/* Reject faculty timetable request */}
            <ConfirmDialog
                open={Boolean(rejectCandidate)}
                title="Reject class schedule request?"
                message={rejectCandidate ? `Reject ${rejectCandidate.facultyName}'s ${rejectCandidate.subjectName} schedule for Grade ${rejectCandidate.gradeName}, Section ${rejectCandidate.sectionName}? The faculty member will receive the reason.` : ""}
                confirmLabel="Reject request"
                cancelLabel="Cancel"
                destructive
                busy={rejecting}
                reasonLabel="Reason for rejection"
                reasonPlaceholder="Explain what needs to be corrected…"
                reasonValue={rejectionReason}
                onReasonChange={setRejectionReason}
                reasonRequired
                onConfirm={() => void confirmRejectRequest()}
                onCancel={() => {
                    if (!rejecting) {
                        setRejectCandidate(null);
                        setRejectionReason("");
                    }
                }}
            />

            {/* Schedule Details Modal */}
            <ScheduleDetailsModal
                open={detailsOpen}
                timetable={selectedTimetable}
                onClose={() => {
                    setDetailsOpen(false);
                    setSelectedTimetable(null);
                }}
            />
        </div>
    );
}
