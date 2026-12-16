import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, BookOpen, CalendarDays, CheckCircle2, Circle, Clock3, RefreshCw } from "lucide-react";
import { getStudentSyllabus, type Syllabus, type SyllabusTopic } from "../services/syllabusService";

type Props = { subjectId: number; subjectName: string; onBack: () => void };

function formatDate(value: string | null) {
    if (!value) return "Not set";
    return new Date(value + "T00:00:00").toLocaleDateString(undefined, {
        day: "numeric", month: "short", year: "numeric",
    });
}

function TopicBranch({ topic, topics }: { topic: SyllabusTopic; topics: SyllabusTopic[] }) {
    const children = topics.filter((item) => item.parentId === topic.id).sort((a, b) => a.position - b.position);
    return (
        <TopicRow topic={topic}>
            {children.length > 0 && (
                <div className="mt-2 space-y-1 border-l border-slate-200 pl-4">
                    {children.map((child) => <TopicBranch key={child.id} topic={child} topics={topics} />)}
                </div>
            )}
        </TopicRow>
    );
}

function TopicRow({ topic, children }: { topic: SyllabusTopic; children?: React.ReactNode }) {
    const section = topic.nodeType === "SECTION";
    return (
        <div className={section ? "rounded-xl border border-slate-200 bg-white p-4" : "py-2"}>
            <div className="flex items-start gap-3">
                <span className={topic.completed ? "mt-0.5 text-emerald-600" : "mt-0.5 text-slate-300"}>
                    {topic.completed ? <CheckCircle2 size={18} /> : <Circle size={18} />}
                </span>
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        {topic.numbering && <span className="text-xs font-semibold text-brand">{topic.numbering}</span>}
                        <p className={section ? "font-semibold text-slate-900" : "text-sm font-medium text-slate-800"}>{topic.title}</p>
                        {!section && (
                            <span className={topic.completed
                                ? "rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700"
                                : "rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500"}>
                                {topic.completed ? "Completed" : "Remaining"}
                            </span>
                        )}
                    </div>
                    {!section && topic.completedAt && (
                        <p className="mt-1 text-xs text-slate-500">Completed on {formatDate(topic.completedAt.slice(0, 10))}</p>
                    )}
                    {topic.remarks && <p className="mt-1 text-xs text-slate-500">{topic.remarks}</p>}
                    {children}
                </div>
            </div>
        </div>
    );
}

export default function StudentSyllabusTracker({ subjectId, subjectName, onBack }: Props) {
    const [syllabus, setSyllabus] = useState<Syllabus | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const load = async () => {
        setLoading(true);
        setError("");
        try {
            setSyllabus(await getStudentSyllabus(subjectId));
        } catch (e: any) {
            const message = e?.response?.data?.message || "Unable to load this subject's syllabus.";
            setError(message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { void load(); }, [subjectId]);

    const sections = useMemo(() => {
        if (!syllabus) return [];
        const topics = syllabus.topics;
        const childrenOf = (parentId: number | null) =>
            topics.filter((topic) => topic.parentId === parentId).sort((a, b) => a.position - b.position);
        const build = (parentId: number | null): SyllabusTopic[] => childrenOf(parentId);
        return build(null).filter((node) => node.nodeType === "SECTION").map((unit) => {
            const descendants: SyllabusTopic[] = [];
            const collect = (parentId: number) => {
                const children = childrenOf(parentId);
                for (const child of children) {
                    descendants.push(child);
                    collect(child.id);
                }
            };
            collect(unit.id);
            const items = descendants.filter((item) => item.nodeType !== "SECTION");
            return { unit, descendants, items, completed: items.filter((item) => item.completed).length };
        });
    }, [syllabus]);

    const progress = syllabus && syllabus.totalTopics > 0
        ? Math.round((syllabus.completedTopics / syllabus.totalTopics) * 100) : 0;

    if (loading) return <div className="space-y-4"><div className="h-28 animate-pulse rounded-2xl bg-slate-200" /><div className="h-64 animate-pulse rounded-2xl bg-slate-100" /></div>;

    if (error || !syllabus) return (
        <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <BookOpen className="mx-auto h-10 w-10 text-slate-300" />
            <h2 className="mt-3 text-lg font-semibold text-slate-900">Syllabus unavailable</h2>
            <p className="mt-2 text-sm text-slate-500">{error || "No syllabus is available for this subject yet."}</p>
            <div className="mt-5 flex justify-center gap-2">
                <button onClick={onBack} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">Back to My Subjects</button>
                <button onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"><RefreshCw size={15} /> Retry</button>
            </div>
        </section>
    );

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
                <div className="mt-6 flex items-end justify-between gap-3">
                    <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Actual syllabus progress</p><p className="mt-1 text-3xl font-bold text-slate-900">{progress}%</p></div>
                    <p className="text-sm text-slate-500">{syllabus.completedTopics} of {syllabus.totalTopics} completed</p>
                </div>
                <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: progress + "%" }} /></div>
                <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5 text-emerald-700"><CheckCircle2 size={14} /> {syllabus.completedTopics} completed</span>
                    <span className="inline-flex items-center gap-1.5"><Clock3 size={14} /> {Math.max(0, syllabus.totalTopics - syllabus.completedTopics)} remaining</span>
                </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-3"><CalendarDays className="text-brand" size={19} /><div><h2 className="font-semibold text-slate-900">Syllabus Schedule</h2><p className="text-xs text-slate-500">Planned coverage period for this subject.</p></div></div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl bg-slate-50 p-3"><p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Start date</p><p className="mt-1 text-sm font-semibold text-slate-800">{formatDate(syllabus.startDate)}</p></div>
                    <div className="rounded-xl bg-slate-50 p-3"><p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">End date</p><p className="mt-1 text-sm font-semibold text-slate-800">{formatDate(syllabus.endDate)}</p></div>
                </div>
            </section>

            <section className="space-y-3">
                <div><h2 className="text-xl font-bold text-slate-900">Syllabus Tracker</h2><p className="mt-1 text-sm text-slate-500">Explore units, topics and their current completion status.</p></div>
                {sections.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">No units have been added to this syllabus.</div>
                ) : sections.map(({ unit, descendants, items, completed }) => {
                    const pct = items.length ? Math.round(completed * 100 / items.length) : 0;
                    return (
                        <details key={unit.id} className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" open>
                            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3">
                                <div className="flex min-w-0 items-center gap-3"><BookOpen className="shrink-0 text-brand" size={19} /><div><p className="font-semibold text-slate-900">{unit.numbering ? unit.numbering + " · " : ""}{unit.title}</p><p className="mt-0.5 text-xs text-slate-500">{completed} of {items.length} topics completed</p></div></div>
                                <div className="flex items-center gap-3"><span className="text-sm font-semibold text-slate-700">{pct}%</span><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600">{items.length > 0 && completed === items.length ? "Completed" : completed > 0 ? "In Progress" : "Not Started"}</span></div>
                            </summary>
                            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: pct + "%" }} /></div>
                            <div className="mt-3 divide-y divide-slate-100">
                                {descendants.filter((item) => item.parentId === unit.id).map((topic) => (
                                    <TopicBranch key={topic.id} topic={topic} topics={descendants} />
                                ))}
                            </div>
                        </details>
                    );
                })}
            </section>
        </div>
    );
}
