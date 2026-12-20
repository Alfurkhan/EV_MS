import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, BookOpen, CalendarDays, Check, ChevronDown, Clock3, Download, ExternalLink, FileText, RefreshCw, Search } from "lucide-react";
import { getStudentSyllabus, type Syllabus, type SyllabusTopic } from "../services/syllabusService";
import { getStudentLearningResourceFile, getStudentLearningResources, type StudentLearningResource } from "../services/studentLearningResourceService";

type Props = { subjectId: number; subjectName: string; onBack: () => void };
type StatusFilter = "ALL" | "PENDING" | "COMPLETED";

function formatDate(value: string | null | undefined) {
    if (!value) return "Not set";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, {
        weekday: "short", day: "numeric", month: "short", year: "numeric",
    });
}

function milestoneKey(numbering: string | null, title: string) {
    return (numbering ?? "").trim().toLowerCase() + "|" + title.trim().toLowerCase().replace(/\s+/g, " ");
}

function UnitResources({ resources, onOpenFile }: {
    resources: StudentLearningResource[];
    onOpenFile: (resource: StudentLearningResource) => void;
}) {
    const [expanded, setExpanded] = useState(false);

    // Keep the syllabus index uncluttered when a unit has no published materials.
    if (!resources.length) return null;

    return (
        <div className="mt-2 w-full min-w-0">
            <button
                type="button"
                aria-expanded={expanded}
                onClick={() => setExpanded(value => !value)}
                className="inline-flex max-w-full items-center gap-2 rounded-lg border border-brand/20 bg-white px-3 py-2 text-xs font-semibold text-brand shadow-sm transition hover:bg-brand-soft/40 focus:outline-none focus:ring-2 focus:ring-brand/20"
            >
                <FileText size={14} />
                <span>Learning Resources</span>
                <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10px]">{resources.length}</span>
                <ChevronDown size={14} className={`transition-transform ${expanded ? "rotate-180" : ""}`} />
            </button>
            {expanded && (
                <div className="mt-2 w-full min-w-0 rounded-lg border border-slate-200 bg-white p-3">
                    <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-700">
                        <FileText size={14} className="text-brand" /> Published learning materials
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {resources.map((resource) => (
                            <div key={resource.id} className="flex min-w-0 max-w-full items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                                <FileText size={14} className="shrink-0 text-slate-500" />
                                <div className="min-w-0">
                                    <p className="max-w-[240px] truncate text-xs font-semibold text-slate-800" title={resource.title}>{resource.title}</p>
                                    <p className="text-[10px] text-slate-500">{resource.facultyName ? `Shared by ${resource.facultyName}` : "Published resource"}</p>
                                </div>
                                {resource.resourceType === "LINK" && resource.externalUrl ? (
                                    <a href={resource.externalUrl} target="_blank" rel="noreferrer" title="Open resource link"
                                        className="rounded-md p-1.5 text-brand hover:bg-brand-soft"><ExternalLink size={14} /></a>
                                ) : (
                                    <button type="button" onClick={() => onOpenFile(resource)} title="Open or download resource"
                                        className="rounded-md p-1.5 text-brand hover:bg-brand-soft"><Download size={14} /></button>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

export default function StudentSyllabusTracker({ subjectId, subjectName, onBack }: Props) {
    const [syllabus, setSyllabus] = useState<Syllabus | null>(null);
    const [resources, setResources] = useState<StudentLearningResource[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [syllabusNotPublished, setSyllabusNotPublished] = useState(false);
    const [resourceError, setResourceError] = useState("");
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
    const [openingResourceId, setOpeningResourceId] = useState<number | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        setSyllabusNotPublished(false);
        setResourceError("");
        try {
            const data = await getStudentSyllabus(subjectId);
            setSyllabus(data);
            try {
                setResources(await getStudentLearningResources(subjectId));
            } catch (resourceLoadError) {
                console.error("Unable to load published student learning resources", resourceLoadError);
                setResources([]);
                setResourceError("Published learning materials could not be loaded.");
            }
        } catch (e: any) {
            setSyllabus(null);
            const status = e?.response?.status;
            // Spring ProblemDetail responses expose the human-readable message as
            // "detail", while other API errors may use "message".
            const responseMessage = e?.response?.data?.detail
                || e?.response?.data?.message
                || e?.response?.data?.title
                || "";
            if (status === 404 && /has not uploaded a syllabus/i.test(responseMessage)) {
                setSyllabusNotPublished(true);
            } else {
                setError(responseMessage || "We couldn't load this subject's syllabus. Please try again.");
            }
        } finally {
            setLoading(false);
        }
    }, [subjectId]);

    useEffect(() => { void load(); }, [load]);

    const filteredTopics = useMemo(() => {
        if (!syllabus) return [];
        const query = search.trim().toLowerCase();
        return syllabus.topics.filter((topic) => {
            const matchesSearch = !query || topic.title.toLowerCase().includes(query)
                || (topic.numbering ?? "").toLowerCase().includes(query);
            const matchesStatus = topic.nodeType === "SECTION" || statusFilter === "ALL"
                || (statusFilter === "COMPLETED" ? topic.completed : !topic.completed);
            return matchesSearch && matchesStatus;
        });
    }, [syllabus, search, statusFilter]);

    const openFile = async (resource: StudentLearningResource) => {
        setOpeningResourceId(resource.id);
        try {
            const blob = await getStudentLearningResourceFile(resource.id);
            const url = URL.createObjectURL(blob);
            const opened = window.open(url, "_blank", "noopener,noreferrer");
            if (!opened) {
                const link = document.createElement("a");
                link.href = url;
                link.download = resource.originalFileName || resource.title;
                document.body.appendChild(link);
                link.click();
                link.remove();
            }
            window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        } catch (e) {
            console.error("Unable to open learning resource", e);
            setResourceError("Unable to open this learning material. Please try again.");
        } finally {
            setOpeningResourceId(null);
        }
    };

    const progress = syllabus && syllabus.totalTopics > 0
        ? Math.round(syllabus.completedTopics * 100 / syllabus.totalTopics) : 0;

    if (loading) return <div className="space-y-4"><div className="h-28 animate-pulse rounded-2xl bg-slate-200" /><div className="h-64 animate-pulse rounded-2xl bg-slate-100" /></div>;

    if (syllabusNotPublished) return (
        <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <BookOpen className="mx-auto h-10 w-10 text-brand/40" />
            <h2 className="mt-3 text-lg font-semibold text-slate-900">Syllabus not published yet</h2>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-500">
                Your faculty hasn't uploaded the syllabus for this subject yet. Once it is published, you'll be able to view the syllabus topics, completion progress and learning materials here.
            </p>
            <div className="mt-5 flex justify-center gap-2">
                <button onClick={onBack} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">Back to My Subjects</button>
                <button onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"><RefreshCw size={15} /> Check again</button>
            </div>
        </section>
    );

    if (error || !syllabus) return (
        <section className="rounded-2xl border border-rose-100 bg-white p-8 text-center shadow-sm">
            <BookOpen className="mx-auto h-10 w-10 text-slate-300" />
            <h2 className="mt-3 text-lg font-semibold text-slate-900">Couldn't load the syllabus</h2>
            <p className="mt-2 text-sm text-slate-500">{error || "Something went wrong while loading this subject's syllabus."}</p>
            <div className="mt-5 flex justify-center gap-2">
                <button onClick={onBack} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">Back to My Subjects</button>
                <button onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"><RefreshCw size={15} /> Retry</button>
            </div>
        </section>
    );

    const unitItems = (unit: SyllabusTopic) => syllabus.topics.filter(topic => topic.nodeType !== "SECTION"
        && topic.position > unit.position
        && !syllabus.topics.some(next => next.nodeType === "SECTION" && next.position > unit.position && next.position < topic.position));

    return (
        <div className="space-y-5">
            <button onClick={onBack} className="inline-flex items-center gap-2 text-sm font-semibold text-brand hover:underline">
                <ArrowLeft size={16} /> Back to My Subjects
            </button>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand"><BookOpen size={15} /> Subject Syllabus</div>
                        <h1 className="mt-2 text-2xl font-bold text-slate-900">{subjectName}</h1>
                        <p className="mt-1 text-sm text-slate-500">{syllabus.academicYearName} · Grade {syllabus.gradeName} · Section {syllabus.sectionName}</p>
                    </div>
                    <span className="rounded-full bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand">{syllabus.totalTopics} learning items</span>
                </div>
                <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
                    <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Syllabus Progress</p><p className="mt-1 text-3xl font-bold text-brand">{progress}%</p></div>
                    <p className="text-sm text-slate-500">{syllabus.completedTopics} of {syllabus.totalTopics} topics and subtopics completed</p>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-brand-soft"><div className="h-full rounded-full bg-brand transition-all" style={{ width: progress + "%" }} /></div>
                <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5 text-emerald-700"><Check size={14} /> {syllabus.completedTopics} completed</span>
                    <span className="inline-flex items-center gap-1.5"><Clock3 size={14} /> {Math.max(0, syllabus.totalTopics - syllabus.completedTopics)} remaining</span>
                    <span className="inline-flex items-center gap-1.5"><CalendarDays size={14} /> {formatDate(syllabus.startDate)} – {formatDate(syllabus.endDate)}</span>
                </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-lg font-semibold text-slate-900">Topic Index</h2>
                    <div className="relative w-full sm:max-w-xs">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search topics…"
                            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15" />
                    </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                    {(["ALL", "PENDING", "COMPLETED"] as StatusFilter[]).map(filter => (
                        <button key={filter} type="button" onClick={() => setStatusFilter(filter)}
                            className={statusFilter === filter
                                ? "rounded-full bg-brand px-3 py-1.5 text-xs font-semibold text-white"
                                : "rounded-full border border-brand/20 bg-brand-soft/50 px-3 py-1.5 text-xs font-semibold text-brand hover:bg-brand-soft"}>
                            {filter === "ALL" ? "All topics" : filter === "PENDING" ? "Pending" : "Completed"}
                        </button>
                    ))}
                </div>
                {resourceError && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{resourceError}</p>}
                <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[560px] text-left text-sm">
                            <thead className="bg-brand-soft/60 text-xs uppercase tracking-wide text-brand">
                                <tr><th className="w-16 px-4 py-3">S.No.</th><th className="px-4 py-3">Topic / Chapter</th><th className="w-52 px-4 py-3 text-right">Status</th></tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {filteredTopics.map(topic => topic.nodeType === "SECTION" ? (
                                    <tr key={topic.id} className="bg-brand-soft/60">
                                        <td colSpan={3} className="px-4 py-3 font-bold text-brand">
                                            <div className="flex min-w-0 flex-col gap-2">
                                                <div className="flex min-w-0 items-start justify-between gap-4">
                                                    <div className="min-w-0 flex-1">
                                                        <span><span className="mr-2 text-xs uppercase tracking-wide">{topic.numbering}</span>{topic.title}</span>
                                                    </div>
                                                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 self-start text-[11px] font-medium">
                                                        {syllabus.milestones?.find(item => item.key === milestoneKey(topic.numbering, topic.title))?.targetDate
                                                            && <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-white/80 px-2.5 py-1 text-brand"><CalendarDays size={12} />Target {formatDate(syllabus.milestones.find(item => item.key === milestoneKey(topic.numbering, topic.title))?.targetDate)}</span>}
                                                        <span className="whitespace-nowrap rounded-full bg-white/80 px-2.5 py-1 text-slate-600">
                                                            {unitItems(topic).filter(item => item.completed).length}/{unitItems(topic).length} completed
                                                        </span>
                                                    </div>
                                                </div>
                                                <UnitResources
                                                    resources={resources.filter(resource => resource.unitTitle.trim().toLowerCase() === topic.title.trim().toLowerCase())}
                                                    onOpenFile={openFile}
                                                />
                                            </div>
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
                                            <div className="flex flex-col items-end gap-1.5">
                                                {topic.completed ? (
                                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700"><Check size={12} />Completed</span>
                                                ) : (
                                                    <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-500">Pending</span>
                                                )}
                                                {topic.completedAt && <span className="text-[11px] font-medium text-slate-500">{formatDate(topic.completedAt)}</span>}
                                                {topic.remarks && <span className="max-w-[260px] text-right text-[11px] text-slate-500">{topic.remarks}</span>}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                                {filteredTopics.length === 0 && <tr><td colSpan={3} className="px-4 py-10 text-center text-sm text-slate-500">No topics match this view.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                </div>
                {openingResourceId !== null && <p className="mt-2 text-xs text-slate-500">Opening learning material…</p>}
            </section>
        </div>
    );
}
