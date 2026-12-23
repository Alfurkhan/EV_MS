import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
    ArrowDown, ArrowDownUp, ArrowLeft, ArrowUp, BookOpen, CalendarCheck, CalendarDays, Check, ChevronRight, FileText,
    History, MessageSquare, Pencil, RefreshCw, Search, Trash2, Undo2, X,
} from "lucide-react";
import toast from "react-hot-toast";
import { getActiveAcademicYear, type AcademicYear } from "../../academic/services/academicYearService";
import { getMyTeachingAssignments, type FacultyTeachingAssignment } from "../services/subjectService";
import {
    getSyllabusForAssignment, previewSyllabus, saveSyllabus, setSyllabusTopicCompletion, removeSyllabusForAssignment, getSyllabusAssignmentHistory,
    updateSyllabusSchedule, updateSyllabusMilestones, type Syllabus, type SyllabusImportPreview, type SyllabusNodeDraft, type SyllabusHistoryPage,
} from "../services/syllabusService";
import FacultyLearningResourcesPanel from "../components/FacultyLearningResourcesPanel";
import FacultySubjectRequestPanel from "../components/FacultySubjectRequestPanel";

type TeachingAssignment = FacultyTeachingAssignment & { key: string };
type TeachingAssignmentGroup = {
    key: string; academicYearId: number; academicYearName: string; gradeId: number; gradeName: string;
    subjectId: number; subjectName: string; subjectCode: string; sections: TeachingAssignment[];
};

type StatusFilter = "ALL" | "PENDING" | "COMPLETED";



function formatFileSize(bytes: number) {
    return bytes < 1024 * 1024 ? (bytes / 1024).toFixed(0) + " KB" : (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function formatScheduleDate(value: string) {
    return new Date(value + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function getPlannedDuration(startDate: string, endDate: string) {
    const start = Date.parse(startDate + "T00:00:00Z");
    const end = Date.parse(endDate + "T00:00:00Z");
    return Math.floor((end - start) / 86400000) + 1;
}

function getMilestoneKey(numbering: string | null, title: string) {
    return ((numbering ?? "") + "|" + title).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function getScheduleMetrics(
    syllabus: Syllabus,
) {
    const { startDate, endDate, completedTopics, totalTopics, topics, milestones } = syllabus;
    const actualProgress = totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;
    const completed = totalTopics > 0 && completedTopics >= totalTopics;

    if (completed) {
        return { status: "Completed", statusClass: "border-emerald-200 bg-emerald-50 text-emerald-700",
            plannedProgress: null as number | null, actualProgress, pace: null as string | null, overdue: false };
    }
    if (!startDate || !endDate) {
        return { status: "Not Scheduled", statusClass: "border-slate-200 bg-slate-100 text-slate-600",
            plannedProgress: null as number | null, actualProgress, pace: null as string | null, overdue: false };
    }

    const toLocalDate = (value: string) => {
        const [year, month, day] = value.split("-").map(Number);
        return new Date(year, month - 1, day);
    };
    const start = toLocalDate(startDate);
    const end = toLocalDate(endDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const units = topics.filter((topic) => topic.nodeType === "SECTION").map((unit) => {
        const nextSection = topics.find((topic) => topic.nodeType === "SECTION" && topic.position > unit.position);
        const items = topics.filter((topic) => topic.nodeType !== "SECTION"
            && topic.position > unit.position && (!nextSection || topic.position < nextSection.position)).length;
        const key = getMilestoneKey(unit.numbering, unit.title);
        const milestone = milestones?.find((item) => item.key === key);
        return { items, targetDate: milestone?.targetDate ?? "" };
    });
    const allMilestonesSet = units.length > 0 && units.every((unit) => unit.targetDate);
    let plannedProgress: number | null = null;
    if (allMilestonesSet) {
        const totalWeight = units.reduce((sum, unit) => sum + unit.items, 0);
        const todayKey = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
        const dueWeight = units.reduce((sum, unit) => sum + (unit.targetDate <= todayKey ? unit.items : 0), 0);
        plannedProgress = totalWeight > 0 ? Math.round((dueWeight / totalWeight) * 100) : null;
    }

    if (today < start) {
        return { status: "Upcoming", statusClass: "border-sky-200 bg-sky-50 text-sky-700",
            plannedProgress: 0, actualProgress, pace: "Not started", overdue: false };
    }
    if (today > end) {
        return { status: "Overdue", statusClass: "border-rose-300 bg-rose-100 text-rose-800 ring-1 ring-rose-200",
            plannedProgress: 100, actualProgress, pace: "Behind schedule", overdue: true };
    }
    const difference = plannedProgress === null ? 0 : actualProgress - plannedProgress;
    const pace = plannedProgress === null ? "Set unit target dates" : difference > 5 ? "Ahead of schedule" : difference < -5 ? "Behind schedule" : "On track";
    return { status: "In Progress", statusClass: "border-brand/20 bg-brand-soft text-brand",
        plannedProgress, actualProgress, pace, overdue: false };
}

export default function FacultyMySubjectsPage() {
    const [searchParams] = useSearchParams();
    const openCreateSubjectRequest = searchParams.get("createSubjectRequest") === "true";
    const [academicYear, setAcademicYear] = useState<AcademicYear | null>(null);
    const [assignments, setAssignments] = useState<TeachingAssignment[]>([]);
    const [selected, setSelected] = useState<TeachingAssignment | null>(null);
    const [syllabus, setSyllabus] = useState<Syllabus | null>(null);
    const [syllabusLoading, setSyllabusLoading] = useState(false);
    const [loading, setLoading] = useState(true);
    const [syllabusFile, setSyllabusFile] = useState<File | null>(null);
    const [preview, setPreview] = useState<SyllabusImportPreview | null>(null);
    const [topics, setTopics] = useState<SyllabusNodeDraft[]>([]);
    const [confirmRemove, setConfirmRemove] = useState(false);
    const [removing, setRemoving] = useState(false);
    const [extracting, setExtracting] = useState(false);
    const [saving, setSaving] = useState(false);
    const [resetProgress, setResetProgress] = useState(false);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
    const [updatingTopicId, setUpdatingTopicId] = useState<number | null>(null);
    const [completionTopic, setCompletionTopic] = useState<Syllabus["topics"][number] | null>(null);
    const [completionRemarks, setCompletionRemarks] = useState("");
    const [savingCompletion, setSavingCompletion] = useState(false);
    const [scheduleOpen, setScheduleOpen] = useState(false);
    const [scheduleStartDate, setScheduleStartDate] = useState("");
    const [scheduleEndDate, setScheduleEndDate] = useState("");
    const [savingSchedule, setSavingSchedule] = useState(false);
    const [milestoneOpen, setMilestoneOpen] = useState(false);
    const [milestoneDates, setMilestoneDates] = useState<Record<string, string>>({});
    const [savingMilestones, setSavingMilestones] = useState(false);
    const [historyOpen, setHistoryOpen] = useState(false);
    const [historyData, setHistoryData] = useState<SyllabusHistoryPage | null>(null);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [historyPage, setHistoryPage] = useState(0);
    const [historySortDirection, setHistorySortDirection] = useState<"ASC" | "DESC">("ASC");


    const load = useCallback(async (showSuccess = false) => {
        setLoading(true);
        try {
            const [year, teachingAssignments] = await Promise.all([getActiveAcademicYear(), getMyTeachingAssignments()]);
            setAcademicYear(year);
            setAssignments(teachingAssignments
                .filter((item) => item.academicYearId === year.id)
                .map((item) => ({ ...item, key: [item.academicYearId, item.gradeId, item.sectionId, item.subjectId].join(":") }))
                .sort((a, b) => a.subjectName.localeCompare(b.subjectName)
                    || a.gradeName.localeCompare(b.gradeName)
                    || a.sectionName.localeCompare(b.sectionName)));
            if (showSuccess) toast.success("Teaching assignments refreshed.");
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not load your current academic year and teaching assignments.");
        } finally {
            setLoading(false);
        }
    }, []);

    const groupedAssignments = useMemo<TeachingAssignmentGroup[]>(() => {
        const grouped = new Map<string, TeachingAssignmentGroup>();
        assignments.forEach((assignment) => {
            const key = [assignment.academicYearId, assignment.gradeId, assignment.subjectId].join(":");
            const group = grouped.get(key) ?? {
                key, academicYearId: assignment.academicYearId, academicYearName: assignment.academicYearName,
                gradeId: assignment.gradeId, gradeName: assignment.gradeName, subjectId: assignment.subjectId,
                subjectName: assignment.subjectName, subjectCode: assignment.subjectCode, sections: [],
            };
            group.sections.push(assignment);
            grouped.set(key, group);
        });
        return [...grouped.values()].map((group) => ({
            ...group, sections: group.sections.sort((a, b) => a.sectionName.localeCompare(b.sectionName)),
        })).sort((a, b) => a.subjectName.localeCompare(b.subjectName) || a.gradeName.localeCompare(b.gradeName));
    }, [assignments]);

    useEffect(() => { void load(); }, [load]);

    const openAssignment = async (assignment: TeachingAssignment) => {
        setSelected(assignment);
        setConfirmRemove(false);
        setSyllabus(null);
        setPreview(null);
        setTopics([]);
        setSyllabusFile(null);
        setSearch("");
        setStatusFilter("ALL");
        setResetProgress(false);
        setSyllabusLoading(true);
        try {
            setSyllabus(await getSyllabusForAssignment(
                assignment.academicYearId, assignment.gradeId, assignment.sectionId, assignment.subjectId,
            ));
        } catch (error: any) {
            if (error?.response?.status !== 404) {
                toast.error(error?.response?.data?.message ?? "Could not load this syllabus tracker.");
            }
        } finally {
            setSyllabusLoading(false);
        }
    };

    const openMilestoneEditor = () => {
        if (!syllabus?.startDate || !syllabus?.endDate) {
            toast.error("Set the shared syllabus schedule before managing milestones.");
            return;
        }
        const units = syllabus.topics.filter((topic) => topic.nodeType === "SECTION");
        if (!units.length) {
            toast.error("Add unit or chapter headings to the syllabus before managing milestones.");
            return;
        }
        const dates: Record<string, string> = {};
        units.forEach((unit) => {
            const key = getMilestoneKey(unit.numbering, unit.title);
            dates[key] = syllabus.milestones?.find((item) => item.key === key)?.targetDate ?? "";
        });
        setMilestoneDates(dates);
        setMilestoneOpen(true);
    };

    const saveMilestones = async () => {
        if (!selected || !syllabus) return;
        const units = syllabus.topics.filter((topic) => topic.nodeType === "SECTION");
        if (units.some((unit) => !milestoneDates[getMilestoneKey(unit.numbering, unit.title)])) {
            toast.error("Choose a target date for every unit or chapter.");
            return;
        }
        setSavingMilestones(true);
        try {
            const saved = await updateSyllabusMilestones({
                academicYearId: selected.academicYearId,
                gradeId: selected.gradeId,
                sectionId: selected.sectionId,
                subjectId: selected.subjectId,
            }, units.map((unit) => ({
                key: getMilestoneKey(unit.numbering, unit.title),
                title: unit.title,
                targetDate: milestoneDates[getMilestoneKey(unit.numbering, unit.title)],
            })));
            setSyllabus({ ...syllabus, milestones: saved });
            setMilestoneOpen(false);
            toast.success("Shared syllabus milestones saved for all assigned sections.");
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not save syllabus milestones.");
        } finally {
            setSavingMilestones(false);
        }
    };

    const openScheduleEditor = () => {
        setScheduleStartDate(syllabus?.startDate ?? "");
        setScheduleEndDate(syllabus?.endDate ?? "");
        setScheduleOpen(true);
    };

    const saveSchedule = async () => {
        if (!selected || !syllabus) return;
        if ((scheduleStartDate && !scheduleEndDate) || (!scheduleStartDate && scheduleEndDate)) {
            toast.error("Choose both dates, or clear both dates to remove the schedule.");
            return;
        }
        if (scheduleStartDate && scheduleEndDate < scheduleStartDate) {
            toast.error("End date cannot be before the start date.");
            return;
        }
        setSavingSchedule(true);
        try {
            const updated = await updateSyllabusSchedule({
                academicYearId: selected.academicYearId,
                gradeId: selected.gradeId,
                sectionId: selected.sectionId,
                subjectId: selected.subjectId,
            }, scheduleStartDate || null, scheduleEndDate || null);
            setSyllabus(updated);
            setScheduleOpen(false);
            toast.success("Shared syllabus schedule updated across assigned sections.");
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not update the syllabus schedule.");
        } finally {
            setSavingSchedule(false);
        }
    };

    const chooseFile = (file: File | null) => {
        setSyllabusFile(file);
        setPreview(null);
        setTopics([]);
    };

    const extract = async () => {
        if (!syllabusFile) {
            toast.error("Choose a syllabus PDF first.");
            return;
        }
        setExtracting(true);
        try {
            const result = await previewSyllabus(syllabusFile);
            setPreview(result);
            setTopics(result.nodes);
            if (result.nodes.length) toast.success(result.detectedTopicCount + " syllabus item(s) extracted. Review the structure before saving.");
            else toast("No topics were detected. You can add them manually.");
        } catch (error: any) {
            toast.error(error?.response?.data?.detail ?? error?.response?.data?.message ?? "Could not extract topics from this syllabus.");
        } finally {
            setExtracting(false);
        }
    };

    const save = async () => {
        if (!selected || !syllabusFile || topics.every((node) => node.nodeType === "SECTION") ||
            topics.some((node) => !node.title.trim())) {
            toast.error("Choose a syllabus PDF and make sure every section, topic and subtopic has a name.");
            return;
        }
        setSaving(true);
        try {
            const saved = await saveSyllabus(
                {
                    academicYearId: selected.academicYearId,
                    gradeId: selected.gradeId,
                    sectionId: selected.sectionId,
                    subjectId: selected.subjectId,
                },
                syllabusFile,
                topics,
                resetProgress,
            );
            setSyllabus(saved);
            setPreview(null);
            setSyllabusFile(null);
            setTopics([]);
            setResetProgress(false);
            toast.success("Shared syllabus updated across all assigned sections.");
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not save this syllabus.");
        } finally {
            setSaving(false);
        }
    };

    const updateNode = (index: number, changes: Partial<SyllabusNodeDraft>) => {
        setTopics((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, ...changes } : item));
    };

    const addNode = (nodeType: SyllabusNodeDraft["nodeType"]) => {
        setTopics((items) => {
            let parentIndex: number | null = null;
            if (nodeType === "TOPIC") {
                const sectionIndex = items.map((item, index) => item.nodeType === "SECTION" ? index : -1).filter((index) => index >= 0).pop();
                parentIndex = sectionIndex ?? null;
            } else if (nodeType === "SUBTOPIC") {
                const topicIndex = items.map((item, index) => item.nodeType === "TOPIC" ? index : -1).filter((index) => index >= 0).pop();
                if (topicIndex == null || topicIndex < 0) {
                    toast.error("Add a main topic before adding a subtopic.");
                    return items;
                }
                parentIndex = topicIndex;
            }
            return [...items, { title: "", nodeType, numbering: "", parentIndex }];
        });
    };

    const moveNode = (index: number, direction: -1 | 1) => {
        setTopics((items) => {
            const selectedNode = items[index];
            if (!selectedNode) return items;
            const descendants = (rootIndex: number) => {
                const found = new Set<number>([rootIndex]);
                let changed = true;
                while (changed) {
                    changed = false;
                    items.forEach((item, itemIndex) => {
                        if (item.parentIndex != null && found.has(item.parentIndex) && !found.has(itemIndex)) {
                            found.add(itemIndex);
                            changed = true;
                        }
                    });
                }
                return [...found].sort((a, b) => a - b);
            };
            const sourceBlock = descendants(index);
            const sourceSet = new Set(sourceBlock);
            let targetIndex = -1;
            if (direction < 0) {
                for (let cursor = index - 1; cursor >= 0; cursor--) {
                    if (!sourceSet.has(cursor) && items[cursor].parentIndex === selectedNode.parentIndex &&
                        items[cursor].nodeType === selectedNode.nodeType) {
                        targetIndex = cursor;
                        break;
                    }
                }
            } else {
                for (let cursor = sourceBlock[sourceBlock.length - 1] + 1; cursor < items.length; cursor++) {
                    if (items[cursor].parentIndex === selectedNode.parentIndex &&
                        items[cursor].nodeType === selectedNode.nodeType) {
                        targetIndex = cursor;
                        break;
                    }
                }
            }
            if (targetIndex < 0) return items;
            const targetBlock = descendants(targetIndex);
            const movedSet = new Set([...sourceBlock, ...targetBlock]);
            const firstIndex = Math.min(sourceBlock[0], targetBlock[0]);
            const replacement = direction < 0 ? [...sourceBlock, ...targetBlock] : [...targetBlock, ...sourceBlock];
            const order: number[] = [];
            for (let cursor = 0; cursor < items.length; cursor++) {
                if (cursor === firstIndex) order.push(...replacement);
                if (!movedSet.has(cursor)) order.push(cursor);
            }
            const remap = new Map<number, number>();
            order.forEach((oldIndex, newIndex) => remap.set(oldIndex, newIndex));
            return order.map((oldIndex) => {
                const item = items[oldIndex];
                return {
                    ...item,
                    parentIndex: item.parentIndex == null ? null : (remap.get(item.parentIndex) ?? null),
                };
            });
        });
    };

    const removeNode = (index: number) => {
        setTopics((items) => {
            const removed = new Set<number>([index]);
            let changed = true;
            while (changed) {
                changed = false;
                items.forEach((item, itemIndex) => {
                    if (item.parentIndex != null && removed.has(item.parentIndex) && !removed.has(itemIndex)) {
                        removed.add(itemIndex);
                        changed = true;
                    }
                });
            }
            const kept = items.filter((_, itemIndex) => !removed.has(itemIndex));
            const remap = new Map<number, number>();
            let nextIndex = 0;
            items.forEach((_, itemIndex) => { if (!removed.has(itemIndex)) remap.set(itemIndex, nextIndex++); });
            return kept.map((item) => ({
                ...item,
                parentIndex: item.parentIndex == null ? null : (remap.get(item.parentIndex) ?? null),
            }));
        });
    };

    const removeSyllabus = async () => {
        if (!selected) return;
        setRemoving(true);
        try {
            await removeSyllabusForAssignment({
                academicYearId: selected.academicYearId,
                gradeId: selected.gradeId,
                sectionId: selected.sectionId,
                subjectId: selected.subjectId,
            });
            setSyllabus(null);
            setConfirmRemove(false);
            toast.success("Shared syllabus removed from all assigned sections.");
        } catch (error: any) {
            toast.error(error?.response?.data?.detail ?? error?.response?.data?.message ?? "Could not remove this syllabus.");
        } finally {
            setRemoving(false);
        }
    };

    const openAssignmentHistory = async (page = 0, direction = historySortDirection) => {
        if (!selected) return;
        setHistoryOpen(true);
        setHistoryLoading(true);
        setHistoryPage(page);
        try {
            const result = await getSyllabusAssignmentHistory({
                academicYearId: selected.academicYearId,
                gradeId: selected.gradeId,
                sectionId: selected.sectionId,
                subjectId: selected.subjectId,
            }, page, 20, direction);
            setHistoryData(result);
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not load syllabus history.");
            setHistoryOpen(false);
        } finally {
            setHistoryLoading(false);
        }
    };

    const openCompletionDialog = (topic: Syllabus["topics"][number]) => {
        setCompletionTopic(topic);
        setCompletionRemarks(topic.remarks ?? "");
    };

    const toggleTopic = async (topicId: number, completed: boolean, remarks: string | null = null) => {
        if (!syllabus) return;
        setUpdatingTopicId(topicId);
        setSavingCompletion(true);
        try {
            const updated = await setSyllabusTopicCompletion(topicId, completed, remarks);
            setSyllabus((current) => {
                if (!current) return current;
                const previous = current.topics.find((topic) => topic.id === topicId);
                const completionDelta = previous?.completed === updated.completed ? 0 : updated.completed ? 1 : -1;
                return {
                    ...current,
                    completedTopics: Math.max(0, current.completedTopics + completionDelta),
                    topics: current.topics.map((topic) => topic.id === topicId ? updated : topic),
                };
            });
            setCompletionTopic(null);
            toast.success(completed ? "Topic completion saved." : "Topic completion undone.");
        } catch (error: any) {
            toast.error(error?.response?.data?.message ?? "Could not update topic status.");
        } finally {
            setUpdatingTopicId(null);
            setSavingCompletion(false);
        }
    };

    const filteredTopics = useMemo(() => {
        if (!syllabus) return [];
        const query = search.trim().toLowerCase();
        const matches = syllabus.topics.filter((node) =>
            node.nodeType !== "SECTION" &&
            (!query || node.title.toLowerCase().includes(query)) &&
            (statusFilter === "ALL" || (statusFilter === "COMPLETED" ? node.completed : !node.completed)),
        );
        if (statusFilter === "ALL" && !query) return syllabus.topics;
        const included = new Set(matches.map((node) => node.id));
        matches.forEach((node) => {
            let parentId = node.parentId;
            while (parentId != null) {
                included.add(parentId);
                parentId = syllabus.topics.find((item) => item.id === parentId)?.parentId ?? null;
            }
        });
        return syllabus.topics.filter((node) => included.has(node.id));
    }, [syllabus, search, statusFilter]);

    if (selected) {
        const progress = syllabus && syllabus.totalTopics > 0
            ? Math.round((syllabus.completedTopics / syllabus.totalTopics) * 100) : 0;
        const scheduleMetrics = syllabus ? getScheduleMetrics(syllabus) : null;
        return (
            <div className="space-y-6">
                <button type="button" onClick={() => setSelected(null)}
                    className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-brand transition hover:bg-brand-soft">
                    <ArrowLeft size={16} /> Back to My Subjects
                </button>

                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-col gap-4 border-l-4 border-brand px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                        <div className="min-w-0">
                            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand">Teaching assignment</p>
                            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{selected.subjectName}</h1>
                            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
                                <span className="font-semibold text-slate-700">{selected.subjectCode}</span>
                                <span className="text-slate-300">·</span>
                                <span>{selected.gradeName}</span>
                                <span className="text-slate-300">·</span>
                                <span>{selected.academicYearName}</span>
                            </div>
                        </div>
                        <span className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full border border-brand/20 bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand">
                            <span className="h-1.5 w-1.5 rounded-full bg-brand" /> Active assignment
                        </span>
                    </div>
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div><h2 className="text-sm font-semibold text-slate-900">Assigned Sections</h2>
                            <p className="mt-0.5 text-xs text-slate-500">Switch sections to view and update their individual progress.</p></div>
                        <div className="flex flex-wrap gap-2">
                            {assignments.filter((item) => item.academicYearId === selected.academicYearId && item.gradeId === selected.gradeId && item.subjectId === selected.subjectId)
                                .map((item) => <button key={item.sectionId} type="button" onClick={() => void openAssignment(item)}
                                    className={item.sectionId === selected.sectionId
                                        ? "rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white shadow-sm"
                                        : "rounded-full border border-brand/20 bg-brand-soft/50 px-4 py-2 text-xs font-semibold text-brand transition hover:bg-brand-soft"}>
                                    {item.sectionName}
                                </button>)}
                        </div>
                    </div>
                </section>

                {syllabusLoading ? (
                    <div className="h-48 animate-pulse rounded-2xl bg-slate-200" />
                ) : (
                    <>
                        <div className="flex flex-wrap items-end justify-between gap-3">
                            <div>
                                <h2 className="text-xl font-bold tracking-tight text-slate-900">Syllabus Tracker</h2>
                                <p className="mt-1 text-sm text-slate-600">
                                    Upload or replace the shared syllabus structure. Each assigned section keeps its own completion progress.
                                </p>
                            </div>
                            {syllabus && (
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="rounded-full border border-brand/20 bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand">{syllabus.totalTopics} learning items</span>
                                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-brand/20 px-3 py-2 text-xs font-semibold text-brand transition hover:bg-brand-soft">
                                        <FileText size={14} /> Replace Shared PDF
                                        <input type="file" accept=".pdf,application/pdf" className="sr-only"
                                            onChange={(event) => { chooseFile(event.currentTarget.files?.[0] ?? null); event.currentTarget.value = ""; }} />
                                    </label>
                                    <button type="button" onClick={() => setConfirmRemove(true)}
                                        className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-50">
                                        <Trash2 size={14} /> Remove Syllabus
                                    </button>
                                </div>
                            )}
                        </div>

                        {syllabus && (
                            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="flex items-start gap-3">
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand"><CalendarDays size={19} /></div>
                                        <div>
                                            <h3 className="font-semibold text-slate-900">Shared Syllabus Schedule</h3>
                                            <p className="mt-0.5 text-xs text-slate-500">Planned coverage period for this subject and grade, shared across assigned sections.</p>
                                        </div>
                                    </div>
                                    <button type="button" onClick={openScheduleEditor}
                                        className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-brand shadow-sm transition hover:bg-brand-soft">
                                        <CalendarDays size={15} /> {syllabus.startDate && syllabus.endDate ? "Edit Schedule" : "Set Schedule"}
                                    </button>
                                    <button type="button" onClick={openMilestoneEditor} disabled={!syllabus.startDate || !syllabus.endDate}
                                        className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-brand/20 bg-brand-soft px-3 py-2 text-sm font-semibold text-brand transition hover:bg-brand/10 disabled:cursor-not-allowed disabled:opacity-50">
                                        <CalendarDays size={15} /> Manage Milestones
                                    </button>
                                </div>
                                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                                    <div className="rounded-xl bg-slate-50 px-4 py-3">
                                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Start Date</p>
                                        <p className="mt-1 text-sm font-semibold text-slate-900">{syllabus.startDate ? formatScheduleDate(syllabus.startDate) : "Not set"}</p>
                                    </div>
                                    <div className="rounded-xl bg-slate-50 px-4 py-3">
                                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">End Date</p>
                                        <p className="mt-1 text-sm font-semibold text-slate-900">{syllabus.endDate ? formatScheduleDate(syllabus.endDate) : "Not set"}</p>
                                    </div>
                                </div>
                                {syllabus.startDate && syllabus.endDate && (
                                    <p className="mt-3 text-xs text-slate-500">Planned duration: <span className="font-semibold text-slate-700">{getPlannedDuration(syllabus.startDate, syllabus.endDate)} days</span></p>
                                )}
                                {scheduleMetrics && (
                                    <div className="mt-4 border-t border-slate-100 pt-4">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${scheduleMetrics.statusClass}`}>
                                                    {scheduleMetrics.status}
                                                </span>
                                                {scheduleMetrics.pace && (
                                                    <span className="text-xs font-medium text-slate-600">{scheduleMetrics.pace}</span>
                                                )}
                                            </div>
                                            {scheduleMetrics.plannedProgress !== null && (
                                                <span className={`text-xs font-semibold ${scheduleMetrics.actualProgress < scheduleMetrics.plannedProgress ? "text-rose-600" : "text-emerald-700"}`}>
                                                    {Math.abs(scheduleMetrics.actualProgress - scheduleMetrics.plannedProgress)} percentage points
                                                    {scheduleMetrics.actualProgress < scheduleMetrics.plannedProgress ? " behind plan" : scheduleMetrics.actualProgress > scheduleMetrics.plannedProgress ? " ahead of plan" : " on plan"}
                                                </span>
                                            )}
                                        </div>
                                        {scheduleMetrics.plannedProgress !== null ? (
                                            <div className="mt-4 space-y-3">
                                                <div>
                                                    <div className="mb-1.5 flex items-center justify-between text-xs">
                                                        <span className="font-medium text-slate-600" title="Calculated from the weighted learning-item count of units whose target completion dates have arrived.">Planned progress ⓘ</span>
                                                        <span className="font-semibold tabular-nums text-slate-700">{scheduleMetrics.plannedProgress}%</span>
                                                    </div>
                                                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                                                        <div className="h-full rounded-full bg-slate-400 transition-all" style={{ width: `${scheduleMetrics.plannedProgress}%` }} />
                                                    </div>
                                                </div>
                                                <div>
                                                    <div className="mb-1.5 flex items-center justify-between text-xs">
                                                        <span className="font-medium text-slate-600">Actual section progress</span>
                                                        <span className="font-semibold tabular-nums text-slate-700">{scheduleMetrics.actualProgress}%</span>
                                                    </div>
                                                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                                                        <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${scheduleMetrics.actualProgress}%` }} />
                                                    </div>
                                                </div>
                                            </div>
                                        ) : (
                                            <p className="mt-3 text-xs text-slate-500">
                                                {scheduleMetrics.status === "Completed"
                                                    ? "All syllabus learning items in this section are complete."
                                                    : !syllabus.milestones?.length
                                                        ? "Set target dates for every unit or chapter to calculate milestone-based planned progress."
                                                        : "Complete the milestone plan to compare planned and actual progress."}
                                            </p>
                                        )}
                                    </div>
                                )}
                            </section>
                        )}

                        {milestoneOpen && syllabus && (
                            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" role="presentation">
                                <section role="dialog" aria-modal="true" aria-labelledby="syllabus-milestones-title"
                                    className="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <h3 id="syllabus-milestones-title" className="text-lg font-bold text-slate-900">Manage Syllabus Milestones</h3>
                                            <p className="mt-1 text-sm text-slate-500">Set a target completion date for every unit. Dates are shared across assigned sections.</p>
                                        </div>
                                        <button type="button" onClick={() => setMilestoneOpen(false)} aria-label="Close milestone editor"
                                            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"><X size={18} /></button>
                                    </div>
                                    <div className="mt-5 max-h-[55vh] space-y-3 overflow-y-auto pr-1">
                                        {syllabus.topics.filter((topic) => topic.nodeType === "SECTION").map((unit) => {
                                            const key = getMilestoneKey(unit.numbering, unit.title);
                                            const nextSection = syllabus.topics.find((topic) => topic.nodeType === "SECTION" && topic.position > unit.position);
                                            const count = syllabus.topics.filter((topic) => topic.nodeType !== "SECTION" && topic.position > unit.position
                                                && (!nextSection || topic.position < nextSection.position)).length;
                                            return (
                                                <label key={key} className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between">
                                                    <span className="min-w-0">
                                                        <span className="block text-sm font-semibold text-slate-800">{unit.numbering ? unit.numbering + " · " : ""}{unit.title}</span>
                                                        <span className="mt-0.5 block text-xs text-slate-500">{count} learning items · contributes proportionally to planned progress</span>
                                                    </span>
                                                    <input type="date" min={syllabus.startDate ?? undefined} max={syllabus.endDate ?? undefined}
                                                        value={milestoneDates[key] ?? ""} onChange={(event) => setMilestoneDates((current) => ({ ...current, [key]: event.target.value }))}
                                                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 sm:w-48" />
                                                </label>
                                            );
                                        })}
                                    </div>
                                    <p className="mt-3 text-xs text-slate-500">Target dates must fall within the shared schedule and follow the unit order.</p>
                                    <div className="mt-6 flex justify-end gap-2">
                                        <button type="button" onClick={() => setMilestoneOpen(false)} disabled={savingMilestones}
                                            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
                                        <button type="button" onClick={() => void saveMilestones()} disabled={savingMilestones}
                                            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50">
                                            {savingMilestones ? "Saving…" : "Save Milestones"}
                                        </button>
                                    </div>
                                </section>
                            </div>
                        )}

                        {scheduleOpen && syllabus && (
                            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" role="presentation">
                                <section role="dialog" aria-modal="true" aria-labelledby="syllabus-schedule-title"
                                    className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <h3 id="syllabus-schedule-title" className="text-lg font-bold text-slate-900">Edit Syllabus Schedule</h3>
                                            <p className="mt-1 text-sm text-slate-500">Set the planned start and end dates for syllabus coverage.</p>
                                        </div>
                                        <button type="button" onClick={() => setScheduleOpen(false)} aria-label="Close schedule editor"
                                            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"><X size={18} /></button>
                                    </div>
                                    <div className="mt-5 grid gap-4 sm:grid-cols-2">
                                        <label className="block text-sm font-medium text-slate-700">Start Date
                                            <input type="date" value={scheduleStartDate} max={scheduleEndDate || undefined}
                                                onChange={(event) => setScheduleStartDate(event.target.value)}
                                                className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15" />
                                        </label>
                                        <label className="block text-sm font-medium text-slate-700">End Date
                                            <input type="date" value={scheduleEndDate} min={scheduleStartDate || undefined}
                                                onChange={(event) => setScheduleEndDate(event.target.value)}
                                                className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15" />
                                        </label>
                                    </div>
                                    <p className="mt-3 text-xs text-slate-500">Leave both dates empty to clear the schedule. The schedule is shared; section completion progress is not affected.</p>
                                    <div className="mt-6 flex flex-wrap justify-end gap-2">
                                        <button type="button" onClick={() => setScheduleOpen(false)} disabled={savingSchedule}
                                            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">Cancel</button>
                                        <button type="button" onClick={() => void saveSchedule()} disabled={savingSchedule || (!!scheduleStartDate !== !!scheduleEndDate)}
                                            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-hover disabled:opacity-50">
                                            {savingSchedule ? "Saving…" : "Save Schedule"}
                                        </button>
                                    </div>
                                </section>
                            </div>
                        )}

                        {preview && (
                            <section className="rounded-2xl border border-brand/20 bg-white p-5 shadow-sm">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div>
                                        <h3 className="font-semibold text-slate-900">Review syllabus structure</h3>
                                        <p className="mt-1 text-xs text-slate-500">{preview.detectedTopicCount} topics and subtopics detected · {preview.sourceFilename}</p>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <button type="button" onClick={() => addNode("SECTION")} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-blue-600 shadow-sm transition hover:bg-blue-50 hover:shadow">+ Heading</button>
                                        <button type="button" onClick={() => addNode("TOPIC")} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-blue-600 shadow-sm transition hover:bg-blue-50 hover:shadow">+ Topic</button>
                                        <button type="button" onClick={() => addNode("SUBTOPIC")} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-blue-600 shadow-sm transition hover:bg-blue-50 hover:shadow">+ Subtopic</button>
                                    </div>
                                </div>
                                {preview.warnings.map((warning, index) => (
                                    <p key={index} className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{warning}</p>
                                ))}
                                <div className="mt-4 max-h-[28rem] space-y-2 overflow-y-auto pr-1">
                                    {topics.map((node, index) => (
                                        <div key={index} className={node.nodeType === "SECTION"
                                            ? "flex items-center gap-2 rounded-xl border border-brand/20 bg-brand-soft/50 p-3"
                                            : node.nodeType === "SUBTOPIC"
                                                ? "ml-8 flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2"
                                                : "ml-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-2"}>
                                            <span className="w-20 shrink-0 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                                                {node.nodeType === "SECTION" ? "Heading" : node.nodeType === "SUBTOPIC" ? "Subtopic" : "Topic"}
                                            </span>
                                            <input value={node.numbering} onChange={(event) => updateNode(index, { numbering: event.target.value })}
                                                aria-label="Original numbering" placeholder={node.nodeType === "SECTION" ? "UNIT I" : "No."}
                                                className="w-20 shrink-0 rounded-md border border-slate-200 bg-white px-2 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-brand" />
                                            <input value={node.title} onChange={(event) => updateNode(index, { title: event.target.value })}
                                                placeholder={node.nodeType === "SECTION" ? "Section heading" : node.nodeType === "SUBTOPIC" ? "Subtopic name" : "Topic name"}
                                                className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15" />
                                            <div className="flex shrink-0 items-center">
                                                <button type="button" onClick={() => moveNode(index, -1)} aria-label="Move syllabus item up"
                                                    className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><ArrowUp size={14} /></button>
                                                <button type="button" onClick={() => moveNode(index, 1)} aria-label="Move syllabus item down"
                                                    className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><ArrowDown size={14} /></button>
                                                <button type="button" onClick={() => removeNode(index)} aria-label="Remove syllabus item"
                                                    className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={15} /></button>
                                            </div>
                                        </div>
                                    ))}
                                    {topics.length === 0 && <p className="py-8 text-center text-sm text-slate-500">No structure items yet. Add a section or topic to begin.</p>}
                                </div>
                                {syllabus && (
                                    <label className="mt-4 flex items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm text-slate-600">
                                        <input type="checkbox" checked={resetProgress} onChange={(event) => setResetProgress(event.target.checked)} className="mt-0.5 accent-[var(--ev-primary)]" />
                                        <span><strong className="font-semibold">Reset existing progress</strong><span className="block text-xs text-slate-500">If unchecked, completion is retained for matching topic names.</span></span>
                                    </label>
                                )}
                                <div className="mt-4 flex flex-wrap justify-end gap-2">
                                    <button type="button" onClick={() => { setPreview(null); setTopics([]); }}
                                        className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">Cancel</button>
                                    <button type="button" onClick={() => void save()}
                                        disabled={saving || topics.every((node) => node.nodeType === "SECTION" || !node.title.trim())}
                                        className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-hover disabled:opacity-50">
                                        {saving ? "Saving…" : syllabus ? "Replace syllabus" : "Save syllabus"}
                                    </button>
                                </div>
                            </section>
                        )}

                        {syllabus && !preview && syllabusFile && (
                            <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand/20 bg-brand-soft/30 p-4">
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-slate-800">Replacement PDF selected</p>
                                    <p className="mt-1 truncate text-xs text-slate-600">{syllabusFile.name} · {formatFileSize(syllabusFile.size)}</p>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <button type="button" onClick={() => chooseFile(null)} disabled={extracting}
                                        className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-white">Cancel</button>
                                    <button type="button" onClick={() => void extract()} disabled={extracting}
                                        className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50">
                                        <RefreshCw size={14} className={extracting ? "animate-spin" : ""} />
                                        {extracting ? "Extracting…" : "Extract replacement"}
                                    </button>
                                </div>
                            </section>
                        )}

                        {syllabus && (
                            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <h2 className="text-lg font-semibold text-slate-900">Syllabus Progress</h2>
                                        <p className="mt-1 text-sm text-slate-500">{syllabus.completedTopics} of {syllabus.totalTopics} topics and subtopics completed</p>
                                    </div>
                                    <span className="text-xl font-bold text-brand">{progress}%</span>
                                </div>
                                <div className="mt-3 h-2 overflow-hidden rounded-full bg-brand-soft">
                                    <div className="h-full rounded-full bg-brand transition-all" style={{ width: progress + "%" }} />
                                </div>

                                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <h3 className="font-semibold text-slate-900">Topic Index</h3>
                                    <div className="relative w-full sm:max-w-xs">
                                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search topics…"
                                            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15" />
                                    </div>
                                </div>
                                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex flex-wrap gap-2">
                                    {(["ALL", "PENDING", "COMPLETED"] as StatusFilter[]).map((filter) => (
                                        <button key={filter} type="button" onClick={() => setStatusFilter(filter)}
                                            className={statusFilter === filter
                                                ? "rounded-full bg-brand px-3 py-1.5 text-xs font-semibold text-white"
                                                : "rounded-full border border-brand/20 bg-brand-soft/50 px-3 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand-soft"}>
                                            {filter === "ALL" ? "All topics" : filter === "PENDING" ? "Pending" : "Completed"}
                                        </button>
                                    ))}
                                    </div>
                                    <button type="button" onClick={() => void openAssignmentHistory(0)}
                                        className="inline-flex items-center gap-2 rounded-lg border border-brand/25 bg-brand-soft/40 px-3.5 py-2 text-sm font-semibold text-brand transition hover:bg-brand-soft">
                                        <History size={16}/> Syllabus History
                                    </button>
                                </div>
                                <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
                                    <div className="overflow-x-auto">
                                        <table className="w-full min-w-[520px] text-left text-sm">
                                            <thead className="bg-brand-soft/60 text-xs uppercase tracking-wide text-brand">
                                                <tr><th className="w-16 px-4 py-3">S.No.</th><th className="px-4 py-3">Topic / Chapter</th><th className="w-48 px-4 py-3 text-right">Status</th></tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {filteredTopics.map((topic) => topic.nodeType === "SECTION" ? (
                                                    <tr key={topic.id} className="bg-brand-soft/60">
                                                        <td colSpan={3} className="relative z-20 px-4 py-3 font-bold text-brand">
                                                            {(() => {
                                                                const nextSection = syllabus.topics.find((item) => item.nodeType === "SECTION" && item.position > topic.position);
                                                                const unitItems = syllabus.topics.filter((item) => item.nodeType !== "SECTION" && item.position > topic.position
                                                                    && (!nextSection || item.position < nextSection.position));
                                                                const unitCompleted = unitItems.filter((item) => item.completed).length;
                                                                const milestone = syllabus.milestones?.find((item) => item.key === getMilestoneKey(topic.numbering, topic.title));
                                                                return (
                                                                    <div className="flex min-w-0 flex-col gap-2">
                                                                        <div className="flex min-w-0 items-start justify-between gap-4">
                                                                            <div className="min-w-0 flex-1">
                                                                                <span><span className="mr-2 text-xs uppercase tracking-wide">{topic.numbering}</span>{topic.title}</span>
                                                                            </div>
                                                                            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 self-start text-[11px] font-medium">
                                                                                {milestone && <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-white/80 px-2.5 py-1 text-brand"><CalendarDays size={12}/>Target {formatScheduleDate(milestone.targetDate)}</span>}
                                                                                <span className="whitespace-nowrap rounded-full bg-white/80 px-2.5 py-1 text-slate-600">{unitCompleted}/{unitItems.length} completed</span>
                                                                            </div>
                                                                        </div>
                                                                        <div className="w-full min-w-0">
                                                                            <FacultyLearningResourcesPanel
                                                                                syllabusId={syllabus.id}
                                                                                unitId={topic.id}
                                                                                unitTitle={topic.title}
                                                                                unitCompleted={unitItems.length > 0 && unitCompleted === unitItems.length}
                                                                            />
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })()}
                                                        </td>
                                                    </tr>
                                                ) : (
                                                    <tr key={topic.id} className="transition hover:bg-slate-50">
                                                        <td className="px-4 py-3 font-medium text-slate-400">{topic.numbering || topic.position}</td>
                                                        <td className={topic.nodeType === "SUBTOPIC" ? "px-4 py-3 pl-10 text-slate-700" : "px-4 py-3 font-medium text-slate-800"}>
                                                            {topic.nodeType === "SUBTOPIC" && <span className="mr-2 text-slate-400">↳</span>}
                                                            {topic.title}
                                                        </td>
                                                        <td className="px-4 py-3 text-right">
                                                            {topic.completed ? (
                                                                <div className="flex flex-col items-end gap-1.5">
                                                                    <span className="inline-flex items-center gap-2">
                                                                        <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700"><Check size={12} className="mr-1 inline" />Completed</span>
                                                                        <button type="button" disabled={updatingTopicId === topic.id} onClick={() => openCompletionDialog(topic)}
                                                                            title="View or edit faculty remarks" className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-brand hover:bg-brand-soft disabled:opacity-50"><Pencil size={13}/>{topic.remarks ? "Edit remark" : "Add remark"}</button>
                                                                        <button type="button" disabled={updatingTopicId === topic.id} onClick={() => void toggleTopic(topic.id, false)}
                                                                            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-brand hover:bg-brand-soft disabled:opacity-50"><Undo2 size={13} />Undo</button>
                                                                    </span>
                                                                    {topic.completedAt && <span className="text-[11px] font-medium text-slate-500">{new Date(topic.completedAt).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span>}
                                                                    {topic.remarks && <span className="max-w-[260px] text-right text-[11px] text-slate-500" title={topic.remarks}><MessageSquare size={11} className="mr-1 inline"/> {topic.remarks}</span>}
                                                                </div>
                                                            ) : (
                                                                <span className="inline-flex items-center gap-2">
                                                                    <button type="button" disabled={updatingTopicId === topic.id} onClick={() => openCompletionDialog(topic)}
                                                                        className="rounded-full border border-brand/30 px-3 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand hover:text-white disabled:opacity-50">
                                                                        {updatingTopicId === topic.id ? "Updating…" : "Complete"}
                                                                    </button>
                                                                </span>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                                {filteredTopics.length === 0 && (
                                                    <tr><td colSpan={3} className="px-4 py-10 text-center text-sm text-slate-500">
                                                        {search ? "No topics match your search." : "No topics in this filter."}
                                                    </td></tr>
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </section>
                        )}

                        {completionTopic && (
                            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" role="presentation">
                                <section role="dialog" aria-modal="true" aria-labelledby="topic-completion-title"
                                    className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <h3 id="topic-completion-title" className="text-lg font-bold text-slate-900">
                                                {completionTopic.completed ? "Edit completion remarks" : "Mark topic as completed"}
                                            </h3>
                                            <p className="mt-1 text-sm text-slate-600">{completionTopic.title}</p>
                                        </div>
                                        <button type="button" onClick={() => setCompletionTopic(null)} aria-label="Close completion dialog"
                                            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={18}/></button>
                                    </div>
                                    <div className="mt-4 rounded-xl bg-emerald-50 p-3">
                                        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800"><CalendarCheck size={15}/> Completion date</div>
                                        <p className="mt-1 text-sm font-bold text-emerald-900">
                                            {completionTopic.completed && completionTopic.completedAt
                                                ? new Date(completionTopic.completedAt).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })
                                                : new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                                        </p>
                                        <p className="mt-1 text-[11px] text-emerald-700">
                                            {completionTopic.completed ? "Original completion date · editing remarks won't change it." : "Recorded automatically when you confirm completion."}
                                        </p>
                                    </div>
                                    <label className="mt-4 block text-sm font-semibold text-slate-700">
                                        Remarks / Comments <span className="font-normal text-slate-400">(Optional)</span>
                                        <textarea value={completionRemarks} maxLength={2000}
                                            onChange={(event) => setCompletionRemarks(event.target.value)}
                                            placeholder="Mention skipped lessons, pending explanations, or other teaching notes…"
                                            rows={4} className="mt-2 w-full resize-y rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-800 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"/>
                                        <span className="mt-1 block text-right text-xs font-normal text-slate-400">{completionRemarks.length}/2000</span>
                                    </label>
                                    <div className="mt-5 flex justify-end gap-2">
                                        <button type="button" onClick={() => setCompletionTopic(null)} disabled={savingCompletion}
                                            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
                                        <button type="button" onClick={() => void toggleTopic(completionTopic.id, true, completionRemarks)}
                                            disabled={savingCompletion || completionRemarks.length > 2000}
                                            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50">
                                            {savingCompletion ? "Saving…" : completionTopic.completed ? "Save Remarks" : "Confirm Completion"}
                                        </button>
                                    </div>
                                </section>
                            </div>
                        )}

                        {historyOpen && (
                            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" role="presentation">
                                <section role="dialog" aria-modal="true" aria-labelledby="topic-history-title"
                                    className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
                                    <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
                                        <div>
                                            <div className="flex items-center gap-2 text-sm font-semibold text-brand"><History size={16}/> Activity history</div>
                                            <h3 id="topic-history-title" className="mt-1 text-lg font-bold text-slate-900">All syllabus activity</h3>
                                            <p className="mt-1 text-xs text-slate-500">{selected?.subjectName} · {selected?.gradeName} · Section {selected?.sectionName} · Completion, reopening and remarks changes</p>
                                        </div>
                                        <button type="button" onClick={() => { setHistoryOpen(false); setHistoryData(null); }}
                                            aria-label="Close history" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={18}/></button>
                                    </div>
                                    <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                                        <div className="mb-4 flex justify-end">
                                            <button type="button" disabled={historyLoading}
                                                onClick={() => {
                                                    const nextDirection = historySortDirection === "ASC" ? "DESC" : "ASC";
                                                    setHistorySortDirection(nextDirection);
                                                    void openAssignmentHistory(0, nextDirection);
                                                }}
                                                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-brand/30 hover:bg-brand-soft/40 hover:text-brand disabled:opacity-50">
                                                <ArrowDownUp size={14}/>
                                                {historySortDirection === "ASC" ? "Newest first" : "Oldest first"}
                                            </button>
                                        </div>
                                        {historyLoading ? (
                                            <div className="py-12 text-center text-sm text-slate-500">Loading activity history…</div>
                                        ) : historyData?.items.length ? (
                                            <div className="space-y-4">
                                                {historyData.items.map((item) => (
                                                    <article key={item.id} className="relative border-l-2 border-brand/20 pl-4">
                                                        <span className="absolute -left-[5px] top-1 h-2 w-2 rounded-full bg-brand"/>
                                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                                            <span className="text-sm font-semibold text-slate-900">
                                                                {item.actionType === "COMPLETED" ? "Marked completed" : item.actionType === "REOPENED" ? "Completion undone" : "Remarks updated"}
                                                            </span>
                                                            <time className="text-xs text-slate-500">{new Date(item.occurredAt).toLocaleString()}</time>
                                                        </div>
                                                        <p className="mt-1 text-xs font-medium text-brand">{item.unitTitle || "Syllabus"} · {item.topicNumbering ? item.topicNumbering + " " : ""}{item.topicTitle}</p>
                                                        <p className="mt-1 text-xs text-slate-500">By {item.facultyName}</p>
                                                        {item.actionType === "REMARKS_UPDATED" && (
                                                            <div className="mt-2 space-y-1 rounded-lg bg-slate-50 p-3 text-xs">
                                                                <p className="font-medium text-slate-500">Previous: {item.previousRemarks || "No remarks"}</p>
                                                                <p className="font-medium text-slate-700">Updated: {item.newRemarks || "No remarks"}</p>
                                                            </div>
                                                        )}
                                                        {item.actionType === "COMPLETED" && item.newRemarks && (
                                                            <p className="mt-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">{item.newRemarks}</p>
                                                        )}
                                                    </article>
                                                ))}
                                            </div>
                                        ) : (
                                            <div className="py-12 text-center">
                                                <History size={28} className="mx-auto text-slate-300"/>
                                                <p className="mt-3 text-sm font-semibold text-slate-700">No activity recorded yet</p>
                                                <p className="mt-1 text-xs text-slate-500">Changes made after history tracking was introduced will appear here.</p>
                                            </div>
                                        )}
                                    </div>
                                    {historyData && historyData.totalPages > 1 && (
                                        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3">
                                            <span className="text-xs text-slate-500">{historyData.totalElements} activities</span>
                                            <div className="flex items-center gap-2">
                                                <button type="button" disabled={historyPage <= 0 || historyLoading}
                                                    onClick={() => void openAssignmentHistory(historyPage - 1)}
                                                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-40">Previous</button>
                                                <span className="text-xs text-slate-500">{historyPage + 1} / {historyData.totalPages}</span>
                                                <button type="button" disabled={historyPage + 1 >= historyData.totalPages || historyLoading}
                                                    onClick={() => void openAssignmentHistory(historyPage + 1)}
                                                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-40">Next</button>
                                            </div>
                                        </div>
                                    )}
                                </section>
                            </div>
                        )}

                        {confirmRemove && (
                            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" role="presentation">
                                <section role="dialog" aria-modal="true" aria-labelledby="remove-syllabus-title"
                                    className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
                                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-600"><Trash2 size={20} /></div>
                                    <h3 id="remove-syllabus-title" className="mt-4 text-lg font-bold text-slate-900">Remove this syllabus?</h3>
                                    <p className="mt-2 text-sm leading-6 text-slate-600">
                                        This will permanently remove the shared syllabus PDF and topic structure for this subject and grade across all assigned sections, along with their recorded progress. This action cannot be undone.
                                    </p>
                                    <div className="mt-6 flex justify-end gap-2">
                                        <button type="button" onClick={() => setConfirmRemove(false)} disabled={removing}
                                            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
                                        <button type="button" onClick={() => void removeSyllabus()} disabled={removing}
                                            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">
                                            {removing ? "Removing…" : "Remove Syllabus"}
                                        </button>
                                    </div>
                                </section>
                            </div>
                        )}

                        {!syllabus && !preview && (
                            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
                                <BookOpen size={34} className="mx-auto text-slate-300" />
                                <h3 className="mt-3 font-semibold text-slate-800">No syllabus uploaded yet</h3>
                                <p className="mt-1 text-sm text-slate-600">Choose a syllabus PDF below to create the shared topic tracker for this subject and grade. All assigned sections will use the same syllabus content.</p>
                                <div className="mt-4 flex flex-col items-center gap-3">
                                    <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-hover">
                                        <FileText size={16} /> Choose PDF
                                        <input type="file" accept=".pdf,application/pdf" className="sr-only"
                                            onChange={(event) => chooseFile(event.target.files?.[0] ?? null)} />
                                    </label>
                                    <p className="text-sm text-slate-500">Searchable PDF · Maximum 25 MB</p>
                                </div>
                                {syllabusFile && (
                                    <div className="mx-auto mt-4 max-w-xl rounded-xl border border-brand/20 bg-white p-3 text-left">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="min-w-0 truncate text-sm font-medium text-slate-700">{syllabusFile.name} · {formatFileSize(syllabusFile.size)}</span>
                                            <button type="button" onClick={() => chooseFile(null)} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={16} /></button>
                                        </div>
                                        <div className="mt-3 flex flex-wrap justify-center gap-2">
                                            <button type="button" onClick={() => void extract()} disabled={extracting}
                                                className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-hover disabled:opacity-50">
                                                <RefreshCw size={15} className={extracting ? "animate-spin" : ""} />
                                                {extracting ? "Extracting topics…" : "Extract syllabus topics"}
                                            </button>
                                            <button type="button" disabled={extracting}
                                                onClick={() => {
                                                    setPreview({ sourceFilename: syllabusFile.name, detectedTopicCount: 0, nodes: [], warnings: ["Add or edit the syllabus structure manually before saving."] });
                                                    setTopics([]);
                                                }}
                                                className="rounded-lg px-3 py-2 text-sm font-medium text-brand transition hover:bg-brand-soft">
                                                Enter topics manually
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>
        );
    }

    return (
        <div className="space-y-7">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h1 className="!text-black text-3xl font-bold">My Subjects</h1>
                    <p className="mt-1 text-sm text-slate-600">View your assigned subjects and manage the shared syllabus with section-specific progress.</p>
                </div>
                <button type="button" onClick={() => void load(true)} disabled={loading}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300">
                    <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh
                </button>
            </div>

            <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand"><CalendarDays size={19} /></div>
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Current Academic Year</p>
                        <p className="mt-0.5 text-lg font-bold text-slate-900">{loading ? "Loading…" : academicYear?.name ?? "Not available"}</p>
                    </div>
                </div>
                <span className="inline-flex w-fit items-center rounded-full border border-brand/30 bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand">{loading ? "Loading" : academicYear?.active ? "Active" : "Unavailable"}</span>
            </section>

            <FacultySubjectRequestPanel openCreateRequest={openCreateSubjectRequest} />

            <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                    <h2 className="text-xl font-bold text-slate-900">My Teaching Assignments</h2>
                    <p className="mt-1 text-sm text-slate-600">Each card represents one subject and grade. Switch between assigned sections to track progress separately.</p>
                </div>
                <span className="text-sm font-medium text-slate-600">{groupedAssignments.length} {groupedAssignments.length === 1 ? "subject" : "subjects"}</span>
            </div>

            {loading ? (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{[1, 2, 3].map((item) => <div key={item} className="h-56 animate-pulse rounded-2xl bg-slate-200" />)}</div>
            ) : groupedAssignments.length === 0 ? (
                <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 text-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-soft text-brand"><BookOpen size={25} /></div>
                    <h3 className="mt-4 text-lg font-semibold text-slate-900">No teaching assignments for this academic year</h3>
                    <p className="mt-1 max-w-md text-sm text-slate-500">Your subjects will appear here after Admin allocates one or more sections to you in Faculty Management.</p>
                </div>
            ) : (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {groupedAssignments.map((group) => (
                        <article key={group.key} role="button" tabIndex={0} onClick={() => group.sections[0] && void openAssignment(group.sections[0])} onKeyDown={(event) => { if ((event.key === "Enter" || event.key === " ") && group.sections[0]) { event.preventDefault(); void openAssignment(group.sections[0]); } }} className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow duration-200 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40">
                            <div className="flex items-start justify-between gap-3">
                                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft text-brand"><BookOpen size={21} /></div>
                                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">Active</span>
                            </div>
                            <h3 className="mt-4 text-lg font-bold text-slate-900">{group.subjectName}</h3>
                            <p className="mt-1 text-sm font-medium text-brand">{group.subjectCode}</p>
                            <div className="mt-4">
                                <div className="flex w-full items-center rounded-t-xl rounded-b-none bg-brand px-4 py-3 text-sm font-semibold text-white">{group.gradeName}</div>
                                <div className="divide-y divide-slate-200 overflow-hidden rounded-b-xl rounded-tr-xl border border-slate-200">
                                    {group.sections.map((section) => (
                                        <button key={section.key} type="button" onClick={(event) => { event.stopPropagation(); void openAssignment(section); }} onKeyDown={(event) => event.stopPropagation()}
                                            className="group/section flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-medium text-slate-700 transition hover:bg-brand-soft/50 focus:outline-none focus-visible:bg-brand-soft/60">
                                            <span>Section {section.sectionName}</span>
                                            <ChevronRight size={17} className="shrink-0 text-brand transition group-hover/section:translate-x-1" />
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </article>
                    ))}
                </div>
            )}
        </div>
    );
}
