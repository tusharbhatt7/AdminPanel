import React, { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { MessageSquare, Send } from 'lucide-react';
import CallButton from '../components/CallButton';
import CaseSteps from '../components/CaseSteps';
import { PageHeader, LoadError, Empty, Loading, RideFacts } from '../components/CaseBits';
import { useAuth } from '../lib/useAuth';
import { useCases } from '../lib/useCases';
import { useNow } from '../lib/useNow';
import { useSelection } from '../lib/useSelection';
import { CASE_STATUS, COMPLAINT_CATEGORIES, caseStatusMeta, roleLabel } from '../lib/cases';
import { formatAge, formatDateTime, toDate } from '../lib/rideStatus';
import { replyToComplaint, setComplaintStatus } from '../services/safetyService';
import { recordAudit, AUDIT_ACTIONS } from '../services/auditService';

export default function Complaints() {
    const { unresolved, finished, loading, error, hasMore, loadMore } = useCases('complaints');
    const [status, setStatus] = useState('');
    const [role, setRole] = useState('');
    const [category, setCategory] = useState('');
    useNow();

    const categories = useMemo(
        () => [...new Set(role ? COMPLAINT_CATEGORIES[role] : Object.values(COMPLAINT_CATEGORIES).flat())],
        [role],
    );

    const rows = [...unresolved, ...finished]
        .filter((c) => (!status || c.status === status) && (!role || c.role === role) && (!category || c.category === category))
        .sort((a, b) => (toDate(b.createdAt)?.getTime() ?? 0) - (toDate(a.createdAt)?.getTime() ?? 0));
    const [selected, select] = useSelection('complaint', rows);
    const filtering = status || role || category;

    return (
        <div className="flex flex-col gap-4">
            <PageHeader title="Complaints">Raised by riders and drivers. They see the status and your reply in their app.</PageHeader>

            <div className="flex flex-wrap gap-2">
                <select aria-label="Filter by status" className="w-auto field" value={status} onChange={(e) => setStatus(e.target.value)}>
                    <option value="">All statuses</option>
                    {Object.entries(CASE_STATUS).map(([key, m]) => <option key={key} value={key}>{m.label}</option>)}
                </select>
                <select
                    aria-label="Filter by role" className="w-auto field" value={role}
                    onChange={(e) => {
                        const next = e.target.value;
                        setRole(next);
                        // Rider and driver categories differ; one that no
                        // longer applies would silently empty the list.
                        if (next && !COMPLAINT_CATEGORIES[next].includes(category)) setCategory('');
                    }}
                >
                    <option value="">Riders and drivers</option>
                    <option value="customer">Riders</option>
                    <option value="driver">Drivers</option>
                </select>
                <select aria-label="Filter by category" className="w-auto field" value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="">All categories</option>
                    {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
            </div>

            {error && <LoadError what="Some complaints" error={error} />}
            {loading ? <Loading /> : (
                <div className={selected ? 'grid gap-4 lg:grid-cols-[340px_1fr]' : 'flex flex-col gap-2'}>
                    <div className="flex flex-col gap-2">
                        {rows.map((c) => {
                            const meta = caseStatusMeta(c.status);
                            return (
                                <button
                                    key={c.id} type="button" aria-pressed={c.id === selected.id}
                                    onClick={() => select(c.id)}
                                    className={`p-3 text-left border rounded-xl bg-surface ${c.id === selected.id ? 'border-brand' : 'border-line hover:border-line-strong'}`}
                                >
                                    <span className="flex items-center justify-between gap-2">
                                        <span className="text-[14px] font-semibold text-fg truncate">{c.category || 'No category'}</span>
                                        <span className={`pill pill-${meta.tone}`}>{meta.label}</span>
                                    </span>
                                    <span className="block text-[12px] text-fg-2 truncate">{c.name || 'Unknown'} · {roleLabel(c.role)} · {formatAge(c.createdAt)}</span>
                                </button>
                            );
                        })}
                        {!rows.length && !error && <Empty icon={MessageSquare}>{filtering ? 'No loaded complaints match these filters.' : 'No complaints.'}</Empty>}
                        {hasMore && <button type="button" className="btn btn-default btn-sm" onClick={loadMore}>Load older complaints</button>}
                    </div>
                    {selected && <ComplaintDetail key={selected.id} complaint={selected} />}
                </div>
            )}
        </div>
    );
}

function ComplaintDetail({ complaint }) {
    const { actor } = useAuth();
    const [reply, setReply] = useState(complaint.adminReply ?? '');
    const [busy, setBusy] = useState(false);
    const meta = caseStatusMeta(complaint.status);
    const text = reply.trim();

    const run = async (write, audit, message) => {
        setBusy(true);
        try {
            await write();
            await recordAudit({ actor, targetType: 'complaint', targetId: complaint.id, targetLabel: complaint.name || complaint.id, ...audit });
            toast.success(message);
        } catch (e) {
            console.error('Complaint update failed:', e);
            toast.error(e?.code === 'permission-denied'
                ? 'Not saved. Someone may have already moved this complaint on.' : 'Not saved. Check the connection and try again.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <section className="flex flex-col gap-4 p-4 border rounded-xl bg-surface border-line lift h-fit">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-[18px] font-bold text-fg">{complaint.category || 'Complaint'}</h2>
                    <p className="text-[13px] text-fg-2">{complaint.name || 'Unknown'} · {roleLabel(complaint.role)} · {formatDateTime(complaint.createdAt)}</p>
                </div>
                <span className={`pill pill-${meta.tone}`}>{meta.label}</span>
            </div>
            <p className="text-[14px] leading-relaxed whitespace-pre-wrap text-fg">{complaint.description || 'No description given.'}</p>
            <CallButton who={roleLabel(complaint.role).toLowerCase()} phone={complaint.phone} />
            <RideFacts record={complaint} />
            <div className="pt-4 border-t border-line">
                <label className="field-label" htmlFor="complaint-reply">Reply from FirstCabs</label>
                <textarea id="complaint-reply" className="field" rows={4} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="They will read this in their app" />
                {complaint.repliedAt && <p className="mt-1 text-[12px] text-fg-3">Last replied {formatDateTime(complaint.repliedAt)} by {complaint.repliedBy}</p>}
                <button
                    type="button" className="mt-2 btn btn-primary btn-sm" disabled={busy || !text || text === complaint.adminReply}
                    onClick={() => run(
                        () => replyToComplaint(complaint.id, text, actor.email || actor.uid),
                        { action: AUDIT_ACTIONS.COMPLAINT_REPLIED, metadata: { reply: text } }, 'Reply sent',
                    )}
                >
                    <Send className="w-3.5 h-3.5" /> {complaint.adminReply ? 'Update reply' : 'Send reply'}
                </button>
            </div>
            <CaseSteps
                status={complaint.status} busy={busy}
                onStep={(to) => run(
                    () => setComplaintStatus(complaint.id, to),
                    { action: AUDIT_ACTIONS.COMPLAINT_UPDATED, metadata: { from: complaint.status, to } }, `Marked ${caseStatusMeta(to).label.toLowerCase()}`,
                )}
            />
        </section>
    );
}
