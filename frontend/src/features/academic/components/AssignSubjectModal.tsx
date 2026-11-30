import { useEffect, useMemo, useState } from "react";
import {
    BookOpen,
    Check,
    ChevronDown,
    Loader2,
    Search,
    X,
} from "lucide-react";

import type { Subject } from "../services/subjectService";

interface Grade {
    id: number;
    name: string;
}

interface AssignSubjectModalProps {
    isOpen: boolean;
    grade: Grade | null;
    subjects: Subject[];
    assignedSubjectIds: Set<number>;
    loadingSubjects: boolean;
    assigning: boolean;
    onClose: () => void;
    onAssign: (subjectIds: number[]) => Promise<void>;
}

export default function AssignSubjectModal({
    isOpen,
    grade,
    subjects,
    assignedSubjectIds,
    loadingSubjects,
    assigning,
    onClose,
    onAssign,
}: AssignSubjectModalProps) {
    const [selectedSubjectIds, setSelectedSubjectIds] = useState<number[]>([]);
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [search, setSearch] = useState("");

    useEffect(() => {
        if (!isOpen) {
            setSelectedSubjectIds([]);
            setDropdownOpen(false);
            setSearch("");
        }
    }, [isOpen]);

    const availableSubjects = useMemo(
        () => subjects.filter((subject) =>
            subject.active && !assignedSubjectIds.has(subject.id)
        ),
        [subjects, assignedSubjectIds]
    );

    const filteredSubjects = useMemo(() => {
        const query = search.trim().toLowerCase();
        if (!query) return availableSubjects;
        return availableSubjects.filter((subject) =>
            subject.name.toLowerCase().includes(query) ||
            subject.code.toLowerCase().includes(query)
        );
    }, [availableSubjects, search]);

    const allFilteredSelected =
        filteredSubjects.length > 0 &&
        filteredSubjects.every((subject) =>
            selectedSubjectIds.includes(subject.id)
        );

    const selectedSubjects = availableSubjects.filter((subject) =>
        selectedSubjectIds.includes(subject.id)
    );

    if (!isOpen || !grade) return null;

    const toggleSubject = (subjectId: number) => {
        setSelectedSubjectIds((current) =>
            current.includes(subjectId)
                ? current.filter((id) => id !== subjectId)
                : [...current, subjectId]
        );
    };

    const toggleSelectAll = () => {
        const filteredIds = filteredSubjects.map((subject) => subject.id);
        setSelectedSubjectIds((current) => {
            if (allFilteredSelected) {
                return current.filter((id) => !filteredIds.includes(id));
            }
            return [...new Set([...current, ...filteredIds])];
        });
    };

    const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (selectedSubjectIds.length === 0) return;
        await onAssign(selectedSubjectIds);
    };

    return (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
            <div
                className="absolute inset-0 bg-black/40"
                onClick={() => {
                    if (!assigning) onClose();
                }}
            />
            <div className="relative z-10 flex max-h-[calc(100vh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
                    <div className="flex items-start gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
                            <BookOpen className="h-4 w-4" />
                        </div>
                        <div>
                            <h2 className="text-sm font-semibold text-slate-800">Assign Subjects</h2>
                            <p className="mt-0.5 text-xs text-slate-500">
                                Choose subjects to add to <span className="font-medium text-slate-700">{grade.name}</span>.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={assigning}
                        aria-label="Close"
                        className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
                        <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-slate-700">Grade</label>
                            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-700">
                                {grade.name}
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-slate-700">Subjects to assign</label>
                            {loadingSubjects ? (
                                <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-500">
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Loading subjects...
                                </div>
                            ) : availableSubjects.length === 0 ? (
                                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3.5 py-3 text-sm text-slate-500">
                                    All active subjects are already assigned to this Grade.
                                </div>
                            ) : (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => setDropdownOpen((open) => !open)}
                                        disabled={assigning}
                                        aria-expanded={dropdownOpen}
                                        className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-300 bg-white px-3.5 py-3 text-left text-sm outline-none transition-colors hover:border-brand focus:border-brand focus:ring-2 focus:ring-brand-soft disabled:opacity-50"
                                    >
                                        <span className={selectedSubjectIds.length ? "font-medium text-slate-800" : "text-slate-500"}>
                                            {selectedSubjectIds.length
                                                ? selectedSubjectIds.length + " subject" + (selectedSubjectIds.length === 1 ? "" : "s") + " selected"
                                                : "Select subjects"}
                                        </span>
                                        <ChevronDown className={"h-4 w-4 text-slate-400 transition-transform " + (dropdownOpen ? "rotate-180" : "")} />
                                    </button>

                                    {dropdownOpen && (
                                        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
                                            <div className="border-b border-slate-200 p-2.5">
                                                <div className="relative">
                                                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                                    <input
                                                        type="search"
                                                        value={search}
                                                        onChange={(event) => setSearch(event.target.value)}
                                                        placeholder="Search by subject or code..."
                                                        className="w-full rounded-md border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft"
                                                    />
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={toggleSelectAll}
                                                    className="mt-2 flex w-full items-center justify-between rounded-md px-2 py-2 text-left text-xs font-semibold text-brand hover:bg-brand-soft"
                                                >
                                                    {allFilteredSelected
                                                        ? "Deselect visible"
                                                        : search.trim()
                                                            ? "Select all search results"
                                                            : "Select all available"}
                                                    <span>{filteredSubjects.length} available</span>
                                                </button>
                                            </div>
                                            <div className="max-h-56 overflow-y-auto p-1">
                                                {filteredSubjects.length === 0 ? (
                                                    <p className="px-3 py-4 text-center text-sm text-slate-500">No subjects match your search.</p>
                                                ) : filteredSubjects.map((subject) => {
                                                    const selected = selectedSubjectIds.includes(subject.id);
                                                    return (
                                                        <label key={subject.id} className="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 transition-colors hover:bg-slate-50">
                                                            <input
                                                                type="checkbox"
                                                                checked={selected}
                                                                onChange={() => toggleSubject(subject.id)}
                                                                disabled={assigning}
                                                                className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
                                                            />
                                                            <span className="min-w-0 flex-1">
                                                                <span className="block truncate text-sm font-medium text-slate-700">{subject.name}</span>
                                                                <span className="block text-xs text-slate-400">{subject.code}</span>
                                                            </span>
                                                            {selected && <Check className="h-4 w-4 text-brand" />}
                                                        </label>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}

                                    {selectedSubjects.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5 pt-1">
                                            {selectedSubjects.map((subject) => (
                                                <span key={subject.id} className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand">
                                                    {subject.name}
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleSubject(subject.id)}
                                                        disabled={assigning}
                                                        aria-label={"Remove " + subject.name}
                                                        className="rounded-full hover:bg-brand/10 disabled:opacity-50"
                                                    >
                                                        <X className="h-3 w-3" />
                                                    </button>
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-5 py-4">
                        <p className="text-xs text-slate-500">{selectedSubjectIds.length} selected</p>
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setSelectedSubjectIds([]);
                                    setSearch("");
                                }}
                                disabled={assigning || selectedSubjectIds.length === 0}
                                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                            >
                                Clear
                            </button>
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={assigning}
                                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={assigning || loadingSubjects || selectedSubjectIds.length === 0}
                                className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {assigning && <Loader2 className="h-4 w-4 animate-spin" />}
                                {assigning
                                    ? "Assigning..."
                                    : "Assign " + selectedSubjectIds.length + " subject" + (selectedSubjectIds.length === 1 ? "" : "s")}
                            </button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
}