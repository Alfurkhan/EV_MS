import { useMemo, useState } from "react";
import { AlertCircle, RefreshCw, SearchX, Users, GraduationCap, Filter, ChevronDown, Search, X } from "lucide-react";

import { useFaculty } from "../hooks/useFaculty";
import FacultyTable from "../components/FacultyTable";
import AddFacultyModal from "../components/AddFacultyModal";
import EditFacultyModal from "../components/EditFacultyModal";
import FacultyDetailsModal from "../components/FacultyDetailsModal";
import GradeAssignmentsTab from "../components/GradeAssignmentsTab";

import type { Faculty } from "../types/faculty";
import ContextualReportButton from "../../reports/components/ContextualReportButton";

export default function FacultyPage() {
    const [activeTab, setActiveTab] = useState<"accounts" | "assignments">("accounts");
    const [assignmentsRefreshKey, setAssignmentsRefreshKey] = useState(0);
    const { faculties, loading, error, refresh } = useFaculty();
    const [search, setSearch] = useState("");
    const [accountStatus, setAccountStatus] = useState("ALL");
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [addFacultyOpen, setAddFacultyOpen] = useState(false);
    const [selectedFaculty, setSelectedFaculty] = useState<Faculty | null>(null);
    const [editFaculty, setEditFaculty] = useState<Faculty | null>(null);

    const filteredFaculties = useMemo(() => {
        const normalizedSearch = search.trim().toLowerCase();
        return faculties.filter((faculty) => {
            const matchesSearch = !normalizedSearch ||
                faculty.fullName.toLowerCase().includes(normalizedSearch) ||
                faculty.email.toLowerCase().includes(normalizedSearch) ||
                (faculty.phoneNumber ?? "").toLowerCase().includes(normalizedSearch);
            let matchesAccountStatus = true;
            if (accountStatus === "ACTIVE") matchesAccountStatus = faculty.accountEnabled && !faculty.accountLocked;
            if (accountStatus === "DISABLED") matchesAccountStatus = !faculty.accountEnabled;
            if (accountStatus === "LOCKED") matchesAccountStatus = faculty.accountLocked;
            return matchesSearch && matchesAccountStatus;
        });
    }, [faculties, search, accountStatus]);

    const handleRefresh = async () => {
        await refresh();
        setAssignmentsRefreshKey((value) => value + 1);
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-4xl font-bold text-slate-800">Faculty</h1>
                    <p className="mt-1 text-slate-500">Manage faculty accounts and teaching assignments</p>
                </div>
                <div className="flex items-center gap-3">
                    <button type="button" onClick={handleRefresh} disabled={loading}
                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60">
                        <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh
                    </button>
                    {activeTab === "accounts" && (
                        <button type="button" onClick={() => setAddFacultyOpen(true)}
                            className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-brand-hover">
                            <span className="text-lg leading-none">+</span> Add Faculty
                        </button>
                    )}
                </div>
            </div>

            <div className="inline-flex w-fit max-w-full flex-wrap gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1">
                <button type="button" onClick={() => setActiveTab("accounts")}
                    className={activeTab === "accounts"
                        ? "inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-brand shadow-sm"
                        : "inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-white/70"}>
                    <Users size={16} /> Faculty Accounts
                </button>
                <button type="button" onClick={() => setActiveTab("assignments")}
                    className={activeTab === "assignments"
                        ? "inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-brand shadow-sm"
                        : "inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-white/70"}>
                    <GraduationCap size={16} /> Grade Assignments
                </button>
            </div>

            {activeTab === "assignments" ? <GradeAssignmentsTab refreshKey={assignmentsRefreshKey} facultyProfiles={faculties} /> : (
                <>
                    {error && (
                        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-700">
                            <AlertCircle size={20} className="mt-0.5 shrink-0" />
                            <div>
                                <p className="font-medium">Unable to load faculty</p>
                                <p className="mt-1 text-sm text-red-600">{error}</p>
                            </div>
                        </div>
                    )}

                    {loading && !faculties.length ? (
                        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-16 shadow-sm">
                            <div className="flex items-center gap-3 text-sm text-slate-500">
                                <RefreshCw size={18} className="animate-spin text-brand" /> Loading faculty...
                            </div>
                        </div>
                    ) : (
                        <>
                            <div className="flex justify-end">
                                <button type="button" onClick={() => setFiltersOpen((open) => !open)} aria-expanded={filtersOpen}
                                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50">
                                    <Filter size={16} /> Filters <ChevronDown size={15} className={filtersOpen ? "rotate-180 transition-transform" : "transition-transform"} />
                                </button>
                            </div>
                            {filtersOpen && <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-3">
                                <label className="relative block md:col-span-2">
                                    <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search faculty by name, email or phone…" className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-700 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15" />
                                </label>
                                <label className="block">
                                    <span className="mb-1.5 block text-xs font-medium text-slate-500">Account Status</span>
                                    <select value={accountStatus} onChange={(event) => setAccountStatus(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15">
                                        <option value="ALL">All Account Status</option><option value="ACTIVE">Active</option><option value="DISABLED">Disabled</option><option value="LOCKED">Locked</option>
                                    </select>
                                </label>
                                {(search || accountStatus !== "ALL") && <div className="md:col-span-3"><button type="button" onClick={() => { setSearch(""); setAccountStatus("ALL"); }} className="inline-flex items-center gap-1.5 text-sm font-medium text-brand transition hover:text-brand-hover"><X size={15} /> Clear Filters</button></div>}
                            </div>}
                            {filteredFaculties.length === 0 && (search || accountStatus !== "ALL") ? (
                                <div className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm">
                                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                                        <SearchX size={24} />
                                    </div>
                                    <h2 className="mt-4 text-base font-semibold text-slate-800">No faculty found</h2>
                                    <p className="mt-1 text-sm text-slate-400">Try changing your search or filters.</p>
                                </div>
                            ) : (
                                <FacultyTable faculties={filteredFaculties}
                                    onViewDetails={setSelectedFaculty}
                                    onEditFaculty={setEditFaculty}
                                    onSuccess={refresh} />
                            )}
                        </>
                    )}
                </>
            )}

            {activeTab === "accounts" && (
                <>
                    <AddFacultyModal open={addFacultyOpen}
                        onClose={() => setAddFacultyOpen(false)} onSuccess={refresh} />
                    <FacultyDetailsModal faculty={selectedFaculty}
                        onClose={() => setSelectedFaculty(null)} />
                    <EditFacultyModal faculty={editFaculty}
                        onClose={() => setEditFaculty(null)} onSuccess={refresh} />
                    <ContextualReportButton report="faculty-directory" />
                </>
            )}
        </div>
    );
}
