import { useEffect, useMemo, useState } from "react";
import { BookOpenCheck, Loader2, Plus, Save, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import api from "../../api/axios";

type PercentageBand = { minPercentage: number; maxPercentage: number; grade: string };
type GpaBand = { minPercentage: number; maxPercentage: number; grade: string; points: number };
type GradingScale = { mode: "PERCENTAGE" | "GPA"; percentageBands: PercentageBand[]; gpaBands: GpaBand[]; maximumGpa: number };

const defaults: GradingScale = {
  mode: "PERCENTAGE",
  percentageBands: [
    { minPercentage: 90, maxPercentage: 100, grade: "A+" },
    { minPercentage: 80, maxPercentage: 89.99, grade: "A" },
    { minPercentage: 70, maxPercentage: 79.99, grade: "B+" },
    { minPercentage: 60, maxPercentage: 69.99, grade: "B" },
    { minPercentage: 50, maxPercentage: 59.99, grade: "C" },
    { minPercentage: 40, maxPercentage: 49.99, grade: "D" },
    { minPercentage: 0, maxPercentage: 39.99, grade: "F" },
  ],
  gpaBands: [
    { minPercentage: 90, maxPercentage: 100, grade: "O", points: 10 },
    { minPercentage: 80, maxPercentage: 89.99, grade: "A+", points: 9 },
    { minPercentage: 70, maxPercentage: 79.99, grade: "A", points: 8 },
    { minPercentage: 60, maxPercentage: 69.99, grade: "B+", points: 7 },
    { minPercentage: 50, maxPercentage: 59.99, grade: "B", points: 6 },
    { minPercentage: 40, maxPercentage: 49.99, grade: "C", points: 5 },
    { minPercentage: 0, maxPercentage: 39.99, grade: "F", points: 0 },
  ],
  maximumGpa: 10,
};

const inputClass = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft";

function parseScale(value?: string): GradingScale {
  if (!value) return defaults;
  try {
    const parsed = JSON.parse(value) as Partial<GradingScale>;
    return {
      mode: parsed.mode === "GPA" ? "GPA" : "PERCENTAGE",
      percentageBands: Array.isArray(parsed.percentageBands) && parsed.percentageBands.length ? parsed.percentageBands : defaults.percentageBands,
      gpaBands: Array.isArray(parsed.gpaBands) && parsed.gpaBands.length ? parsed.gpaBands : defaults.gpaBands,
      maximumGpa: Number(parsed.maximumGpa) > 0 ? Number(parsed.maximumGpa) : defaults.maximumGpa,
    };
  } catch { return defaults; }
}

export default function AcademicSettings() {
  const [scale, setScale] = useState<GradingScale>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    api.get<Record<string, string>>("/admin/settings")
      .then(({ data }) => { if (active) setScale(parseScale(data["academic.gradingScale"])); })
      .catch((error) => toast.error(error?.response?.data?.message ?? "Unable to load academic settings."))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const bands = scale.mode === "PERCENTAGE" ? scale.percentageBands : scale.gpaBands;
  const sortedBands = useMemo(() => [...bands].sort((a, b) => b.minPercentage - a.minPercentage), [bands]);
  const updatePercentageBand = (index: number, patch: Partial<PercentageBand>) => setScale(current => ({
    ...current, percentageBands: current.percentageBands.map((band, i) => i === index ? { ...band, ...patch } : band),
  }));
  const updateGpaBand = (index: number, patch: Partial<GpaBand>) => setScale(current => ({
    ...current, gpaBands: current.gpaBands.map((band, i) => i === index ? { ...band, ...patch } : band),
  }));
  const addBand = () => setScale(current => current.mode === "PERCENTAGE"
    ? { ...current, percentageBands: [...current.percentageBands, { minPercentage: 0, maxPercentage: 0, grade: "New grade" }] }
    : { ...current, gpaBands: [...current.gpaBands, { minPercentage: 0, maxPercentage: 0, grade: "New grade", points: 0 }] });
  const removeBand = (index: number) => setScale(current => current.mode === "PERCENTAGE"
    ? { ...current, percentageBands: current.percentageBands.filter((_, i) => i !== index) }
    : { ...current, gpaBands: current.gpaBands.filter((_, i) => i !== index) });

  const save = async () => {
    if (!scale.percentageBands.length || !scale.gpaBands.length) {
      toast.error("Each grading system must contain at least one grade band."); return;
    }
    const activeBands = scale.mode === "PERCENTAGE" ? scale.percentageBands : scale.gpaBands;
    if (activeBands.some(b => !b.grade.trim() || !Number.isFinite(b.minPercentage) || !Number.isFinite(b.maxPercentage)
      || b.minPercentage < 0 || b.maxPercentage > 100 || b.minPercentage > b.maxPercentage)) {
      toast.error("Check the grade labels and percentage ranges. Ranges must be between 0 and 100."); return;
    }
    if (scale.mode === "GPA" && (scale.gpaBands.some(b => !Number.isFinite(b.points) || b.points < 0 || b.points > scale.maximumGpa)
      || !Number.isFinite(scale.maximumGpa) || scale.maximumGpa <= 0 || scale.maximumGpa > 100)) {
      toast.error("GPA points must be between zero and the configured maximum."); return;
    }
    const ordered = [...activeBands].sort((a, b) => a.minPercentage - b.minPercentage);
    if (ordered[0].minPercentage !== 0 || ordered[ordered.length - 1].maxPercentage !== 100) {
      toast.error("Grade bands must cover the full percentage range from 0 to 100."); return;
    }
    for (let i = 1; i < ordered.length; i++) {
      if (ordered[i].minPercentage <= ordered[i - 1].maxPercentage) {
        toast.error("Percentage ranges cannot overlap."); return;
      }
      if (Math.abs(ordered[i].minPercentage - (ordered[i - 1].maxPercentage + 0.01)) > 0.000001) {
        toast.error("Grade percentage ranges must cover every percentage without gaps."); return;
      }
    }
    setSaving(true);
    try {
      await api.put("/admin/settings", { settings: { "academic.gradingScale": JSON.stringify(scale) } });
      toast.success("Grading settings saved successfully.");
    } catch (error: any) {
      toast.error(error?.response?.data?.message ?? error?.response?.data?.detail ?? "Unable to save grading settings.");
    } finally { setSaving(false); }
  };

  if (loading) return <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-slate-500"><Loader2 size={20} className="animate-spin text-brand"/>Loading academic settings…</div>;

  return <div className="space-y-7 pt-6">
    <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-start gap-3"><BookOpenCheck size={20} className="mt-0.5 text-brand"/><div><h3 className="text-sm font-semibold text-slate-900">Academic year</h3><p className="mt-1 text-sm leading-6 text-slate-600">The active academic year remains managed in Academic Management and is already used by academic workflows. This page will not introduce a second, conflicting academic-year selector.</p></div></div>
    </section>
    <section className="space-y-5">
      <div><h3 className="text-base font-semibold text-slate-900">Grading system</h3><p className="mt-1 text-sm text-slate-500">Choose the format used for published assessment grades. Both configurations are retained, but only the selected format is applied and displayed.</p></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <button type="button" onClick={() => setScale(current => ({ ...current, mode: "PERCENTAGE" }))} className={`rounded-xl border p-4 text-left transition ${scale.mode === "PERCENTAGE" ? "border-brand bg-brand-soft ring-1 ring-brand/20" : "border-slate-200 hover:bg-slate-50"}`}>
          <span className="block text-sm font-semibold text-slate-900">Percentage / Letter grade</span><span className="mt-1 block text-xs text-slate-500">Display a letter grade based on the student's percentage.</span>
        </button>
        <button type="button" onClick={() => setScale(current => ({ ...current, mode: "GPA" }))} className={`rounded-xl border p-4 text-left transition ${scale.mode === "GPA" ? "border-brand bg-brand-soft ring-1 ring-brand/20" : "border-slate-200 hover:bg-slate-50"}`}>
          <span className="block text-sm font-semibold text-slate-900">Points / GPA</span><span className="mt-1 block text-xs text-slate-500">Convert the percentage into configurable grade points.</span>
        </button>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h4 className="text-sm font-semibold text-slate-900">{scale.mode === "PERCENTAGE" ? "Percentage grade bands" : "GPA point bands"}</h4><p className="mt-1 text-xs text-slate-500">Edit labels and ranges. These bands are used to classify the percentage earned.</p></div><button type="button" onClick={addBand} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Plus size={15}/>Add grade band</button></div>
      {scale.mode === "GPA" && <label className="block max-w-xs text-sm font-medium text-slate-700">Maximum GPA<input type="number" min="0.1" max="100" step="0.1" className={`${inputClass} mt-1`} value={scale.maximumGpa} onChange={e => setScale(current => ({ ...current, maximumGpa: Number(e.target.value) }))}/></label>}
      <div className="overflow-hidden rounded-xl border border-slate-200">
        <div className={`hidden grid-cols-12 gap-3 bg-slate-50 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 sm:grid ${scale.mode === "GPA" ? "" : ""}`}>
          <span className="col-span-4">Grade label</span><span className="col-span-3">Minimum %</span><span className="col-span-3">Maximum %</span>{scale.mode === "GPA" && <span className="col-span-1">Points</span>}<span className="col-span-1"/>
        </div>
        <div className="divide-y divide-slate-100">
          {sortedBands.map((band) => {
            const originalIndex = bands.findIndex(item => item === band);
            return <div key={originalIndex} className={`grid gap-3 px-4 py-3 sm:grid-cols-12 sm:items-center ${scale.mode === "GPA" ? "" : ""}`}>
              <label className="text-xs font-medium text-slate-500 sm:col-span-4"><span className="mb-1 block sm:hidden">Grade label</span><input className={inputClass} value={band.grade} onChange={e => scale.mode === "PERCENTAGE" ? updatePercentageBand(originalIndex, { grade: e.target.value }) : updateGpaBand(originalIndex, { grade: e.target.value })}/></label>
              <label className="text-xs font-medium text-slate-500 sm:col-span-3"><span className="mb-1 block sm:hidden">Minimum percentage</span><input type="number" min="0" max="100" step="0.01" className={inputClass} value={band.minPercentage} onChange={e => scale.mode === "PERCENTAGE" ? updatePercentageBand(originalIndex, { minPercentage: Number(e.target.value) }) : updateGpaBand(originalIndex, { minPercentage: Number(e.target.value) })}/></label>
              <label className="text-xs font-medium text-slate-500 sm:col-span-3"><span className="mb-1 block sm:hidden">Maximum percentage</span><input type="number" min="0" max="100" step="0.01" className={inputClass} value={band.maxPercentage} onChange={e => scale.mode === "PERCENTAGE" ? updatePercentageBand(originalIndex, { maxPercentage: Number(e.target.value) }) : updateGpaBand(originalIndex, { maxPercentage: Number(e.target.value) })}/></label>
              {scale.mode === "GPA" && <label className="text-xs font-medium text-slate-500 sm:col-span-1"><span className="mb-1 block sm:hidden">Points</span><input type="number" min="0" max={scale.maximumGpa} step="0.1" className={inputClass} value={(band as GpaBand).points} onChange={e => updateGpaBand(originalIndex, { points: Number(e.target.value) })}/></label>}
              <div className="flex justify-end sm:col-span-1"><button type="button" onClick={() => removeBand(originalIndex)} disabled={bands.length <= 1} title="Remove grade band" className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"><Trash2 size={16}/></button></div>
            </div>;
          })}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5"><p className="max-w-xl text-xs leading-5 text-slate-500">Original marks and percentages remain part of the assessment record. Changing the selected format affects future result publications.</p><button type="button" onClick={() => void save()} disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm disabled:opacity-50"><Save size={16}/>{saving ? "Saving…" : "Save grading settings"}</button></div>
    </section>
  </div>;
}
