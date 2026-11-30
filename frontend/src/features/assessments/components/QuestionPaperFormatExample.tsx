import { Eye, FileText, X } from "lucide-react";
import { useState } from "react";

export default function QuestionPaperFormatExample() {
    const [open, setOpen] = useState(false);

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-brand/20 bg-white px-3 py-2 text-xs font-semibold text-brand transition hover:bg-brand-soft"
            >
                <Eye size={14} /> View format example
            </button>

            {open && (
                <div
                    className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/55 p-3 sm:p-6"
                    onClick={() => setOpen(false)}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="question-paper-example-title"
                        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                            <div className="flex items-center gap-3">
                                <span className="rounded-lg bg-brand-soft p-2 text-brand"><FileText size={18} /></span>
                                <div>
                                    <h2 id="question-paper-example-title" className="font-bold text-slate-900">Question paper format example</h2>
                                    <p className="text-xs text-slate-500">Preview only · This example cannot be downloaded</p>
                                </div>
                            </div>
                            <button type="button" onClick={() => setOpen(false)} aria-label="Close example" className="rounded-full p-2 text-slate-500 hover:bg-slate-100"><X size={19} /></button>
                        </header>

                        <div className="overflow-y-auto p-4 sm:p-6">
                            <div className="mx-auto max-w-2xl rounded-md border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
                                <div className="border-b-2 border-slate-800 pb-4 text-center">
                                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">School / Institution Name</p>
                                    <h3 className="mt-2 text-xl font-bold text-slate-900">Sample Question Paper</h3>
                                    <p className="mt-1 text-sm text-slate-600">Subject: Science · Grade: 8</p>
                                    <p className="mt-1 text-xs text-slate-500">Total Marks: 5 · Duration: 15 minutes</p>
                                </div>

                                <div className="my-4 rounded bg-slate-50 p-3 text-sm text-slate-700">
                                    <p className="font-semibold">Instructions</p>
                                    <ul className="mt-1 list-disc space-y-1 pl-5 text-xs sm:text-sm">
                                        <li>Keep each question numbered and on a separate line.</li>
                                        <li>For multiple-choice questions, put each option on its own line and label A, B, C, D.</li>
                                        <li>Use selectable text in a PDF or a DOCX document.</li>
                                    </ul>
                                </div>

                                <div className="space-y-5 text-sm leading-6 text-slate-800">
                                    <article>
                                        <p className="font-medium">1. Which planet is known as the Red Planet?</p>
                                        <div className="mt-1 grid gap-1 pl-4 sm:grid-cols-2">
                                            <p>A. Venus</p><p>B. Mars</p><p>C. Jupiter</p><p>D. Mercury</p>
                                        </div>
                                    </article>
                                    <article>
                                        <p className="font-medium">2. What is the process by which plants make their food?</p>
                                        <div className="mt-1 grid gap-1 pl-4 sm:grid-cols-2">
                                            <p>A. Respiration</p><p>B. Evaporation</p><p>C. Photosynthesis</p><p>D. Digestion</p>
                                        </div>
                                    </article>
                                    <article>
                                        <p className="font-medium">3. Explain one function of the human skeleton.</p>
                                        <p className="mt-2 border-b border-dashed border-slate-300" />
                                        <p className="mt-2 border-b border-dashed border-slate-300" />
                                    </article>
                                </div>
                                <p className="mt-6 border-t border-slate-200 pt-3 text-center text-xs text-slate-500">— End of sample —</p>
                            </div>

                            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                                <p className="font-semibold">For reliable extraction</p>
                                <p>Follow the numbering and option labels shown above. Keep question text and each option on separate lines. Avoid tables, columns, scanned pages, handwritten text, or image-only PDFs. The importer does not extract answer keys—set correct answers in the assessment editor after importing.</p>
                            </div>
                        </div>

                        <footer className="border-t border-slate-200 bg-slate-50 px-5 py-3 text-right">
                            <button type="button" onClick={() => setOpen(false)} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover">Got it</button>
                        </footer>
                    </section>
                </div>
            )}
        </>
    );
}
