import { useEffect, useState } from "react";
import ConfirmDialog from "../../../components/ConfirmDialog";
import { approveTimetable, getPendingTimetableApprovals, rejectTimetable } from "../services/timetableService";
import type { Timetable } from "../types/timetable";
import toast from "react-hot-toast";

export default function TimetableApprovalPage() {
    const [items,setItems]=useState<Timetable[]>([]);
    const [loading,setLoading]=useState(true);
    const [rejectCandidate,setRejectCandidate]=useState<Timetable|null>(null);
    const [rejectionReason,setRejectionReason]=useState("");
    const [rejecting,setRejecting]=useState(false);
    const refresh=async()=>{setLoading(true);try{setItems(await getPendingTimetableApprovals());}catch{toast.error("Could not load pending timetables.");}finally{setLoading(false);}};
    useEffect(()=>{void refresh();},[]);
    const approve=async(id:number)=>{try{await approveTimetable(id);toast.success("Timetable approved and published.");await refresh();}catch(error:any){toast.error(error?.response?.data?.message??"Approval failed. Check for timetable conflicts.");}};
    const openRejectDialog=(item:Timetable)=>{setRejectCandidate(item);setRejectionReason("");};
    const reject=async()=>{if(!rejectCandidate||!rejectionReason.trim())return;setRejecting(true);try{await rejectTimetable(rejectCandidate.id,rejectionReason.trim());toast.success("Timetable rejected.");setRejectCandidate(null);setRejectionReason("");await refresh();}catch{toast.error("Could not reject timetable.");}finally{setRejecting(false);}};
    return <div className="mx-auto max-w-6xl space-y-5">
        <header><h1 className="text-2xl font-bold text-slate-900">Timetable Approval Queue</h1><p className="mt-1 text-sm text-slate-600">Review faculty submissions. Approving publishes the timetable to students; rejection requires a reason.</p></header>
        <section className="rounded-2xl border bg-white p-6 shadow-sm">
            {loading?<p className="text-sm text-slate-500">Loading submissions…</p>:items.length===0?<p className="text-sm text-slate-500">There are no pending submissions.</p>:
            <div className="space-y-4">{items.map(item=><article key={item.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-4"><div>
                    <h2 className="font-semibold text-slate-900">{item.subjectName} ({item.subjectCode})</h2>
                    <p className="mt-1 text-sm text-slate-600">{item.facultyName} · Grade {item.gradeName}, Section {item.sectionName}</p>
                    <p className="text-sm text-slate-600">{item.dayOfWeek}, {item.startTime}–{item.endTime} · {item.startDate} to {item.endDate}</p>
                    <p className="text-sm text-slate-600">{item.classType==="ONLINE"?item.meetingLink:item.room}</p>
                    {item.notes&&<p className="mt-1 text-sm text-slate-500">Notes: {item.notes}</p>}
                </div><div className="flex gap-2"><button onClick={()=>void approve(item.id)} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">Approve</button><button onClick={()=>openRejectDialog(item)} className="rounded-lg border border-rose-300 px-4 py-2 text-sm font-semibold text-rose-700">Reject</button></div></div>
            </article>)}</div>}
        </section>
        <ConfirmDialog
            open={Boolean(rejectCandidate)}
            title="Reject timetable submission?"
            message={rejectCandidate ? `Reject ${rejectCandidate.facultyName}'s ${rejectCandidate.subjectName} timetable submission for Grade ${rejectCandidate.gradeName}, Section ${rejectCandidate.sectionName}? The faculty member will be able to see the rejection reason.` : ""}
            confirmLabel="Reject submission"
            cancelLabel="Cancel"
            destructive
            busy={rejecting}
            reasonLabel="Reason for rejection"
            reasonPlaceholder="Explain what needs to be corrected…"
            reasonValue={rejectionReason}
            onReasonChange={setRejectionReason}
            reasonRequired
            onConfirm={()=>void reject()}
            onCancel={()=>{if(!rejecting){setRejectCandidate(null);setRejectionReason("");}}}
        />
    </div>;
}
