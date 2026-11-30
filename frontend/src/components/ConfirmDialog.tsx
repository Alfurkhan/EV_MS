import { AlertTriangle, X } from "lucide-react";

interface ConfirmDialogProps {
    open: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    destructive?: boolean;
    busy?: boolean;
    reasonLabel?: string;
    reasonPlaceholder?: string;
    reasonValue?: string;
    onReasonChange?: (value: string) => void;
    reasonRequired?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
}

export default function ConfirmDialog({
    open,
    title,
    message,
    confirmLabel = "Confirm",
    cancelLabel = "Cancel",
    destructive = false,
    busy = false,
    reasonLabel,
    reasonPlaceholder = "Enter a reason…",
    reasonValue = "",
    onReasonChange,
    reasonRequired = false,
    onConfirm,
    onCancel,
}: ConfirmDialogProps) {
    if (!open) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4" role="presentation">
            <section role="alertdialog" aria-modal="true" aria-labelledby="confirm-dialog-title" aria-describedby="confirm-dialog-message" className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
                <div className="flex items-start gap-3">
                    <span className={`rounded-full p-2 ${destructive ? "bg-rose-50 text-rose-600" : "bg-brand-soft text-brand"}`}>
                        <AlertTriangle size={20} />
                    </span>
                    <div className="min-w-0 flex-1">
                        <h2 id="confirm-dialog-title" className="font-semibold text-slate-900">{title}</h2>
                        <p id="confirm-dialog-message" className="mt-2 text-sm leading-6 text-slate-600">{message}</p>
                    </div>
                    <button type="button" onClick={onCancel} disabled={busy} aria-label="Close confirmation" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-40">
                        <X size={18} />
                    </button>
                </div>
                {reasonLabel && (
                    <div className="mt-4">
                        <label htmlFor="confirm-dialog-reason" className="mb-1.5 block text-sm font-semibold text-slate-700">
                            {reasonLabel}{reasonRequired && <span className="ml-1 text-rose-600">*</span>}
                        </label>
                        <textarea
                            id="confirm-dialog-reason"
                            value={reasonValue}
                            onChange={(event) => onReasonChange?.(event.target.value)}
                            placeholder={reasonPlaceholder}
                            rows={4}
                            required={reasonRequired}
                            disabled={busy}
                            className="w-full resize-y rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-soft disabled:bg-slate-50"
                        />
                        {reasonRequired && !reasonValue.trim() && (
                            <p className="mt-1 text-xs text-slate-500">A reason is required to continue.</p>
                        )}
                    </div>
                )}
                <div className="mt-6 flex justify-end gap-2">
                    <button type="button" onClick={onCancel} disabled={busy} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">
                        {cancelLabel}
                    </button>
                    <button type="button" onClick={onConfirm} disabled={busy || (reasonRequired && !reasonValue.trim())} className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${destructive ? "bg-rose-600 hover:bg-rose-700" : "bg-brand hover:bg-brand-hover"}`}>
                        {busy ? "Please wait…" : confirmLabel}
                    </button>
                </div>
            </section>
        </div>
    );
}
