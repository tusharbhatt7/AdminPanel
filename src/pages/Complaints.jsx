import React, { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { MessageSquare, Send } from 'lucide-react';
import CallButton from '../components/CallButton';
import CaseSteps from '../components/CaseSteps';
import { CaseColumns, CaseItem, RideFacts } from '../components/CaseBits';
import { Empty, Field, LoadError, PageHeader, SkeletonCards } from '../components/ui';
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
    const { selected, select, chosen, unchoose } = useSelection('complaint', rows);
    const filtering = status || role || category;

    const older = hasMore && <button type="button" className="btn btn-default" onClick={loadMore}>Load older complaints</button>;

    return (
        <div className="flex flex-col gap-5">
            <PageHeader title="Complaints">Raised by riders and drivers. They see the status and your reply in their app.</PageHeader>

            <div className="flex flex-wrap items-center gap-2.5">
                <select aria-label="Status" className="field w-auto max-sm:flex-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
                    <option value="">All statuses</option>
                    {Object.entries(CASE_STATUS).map(([key, m]) => <option key={key} value={key}>{m.label}</option>)}
                </select>
                <select
                    aria-label="Raised by" className="field w-auto max-sm:flex-auto" value={role}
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
                <select aria-label="Category" className="field w-auto max-sm:w-full" value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="">All categories</option>
                    {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                {!loading && <p className="text-sm text-fg-2 sm:ml-auto"><span className="font-semibold text-fg">{rows.length}</span> {rows.length === 1 ? 'complaint' : 'complaints'}</p>}
            </div>

            {error && <LoadError what="Some complaints" error={error} />}
            {loading ? <SkeletonCards /> : !rows.length ? (
                !error && (
                    <div className="card">
                        <Empty icon={MessageSquare} title={filtering ? 'No loaded complaints match these filters' : 'No complaints'} action={older} />
                    </div>
                )
            ) : (
                <CaseColumns
                    showCase={chosen} onBack={unchoose} backLabel="All complaints"
                    list={(
                        <>
                            {rows.map((c) => {
                                const meta = caseStatusMeta(c.status);
                                return (
                                    <CaseItem key={c.id} selected={c.id === selected.id} onSelect={() => select(c.id)}>
                                        <span className="flex items-center justify-between gap-2">
                                            <span className="truncate font-semibold text-fg">{c.category || 'No category'}</span>
                                            <span className={`pill pill-${meta.tone}`}>{meta.label}</span>
                                        </span>
                                        <span className="block truncate text-sm text-fg-2">{c.name || 'Unknown'}, {roleLabel(c.role).toLowerCase()}, {formatAge(c.createdAt)}</span>
                                    </CaseItem>
                                );
                            })}
                            {older}
                        </>
                    )}
                >
                    <ComplaintDetail key={selected.id} complaint={selected} />
                </CaseColumns>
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
        <section className="card overflow-hidden">
            <div className="flex flex-col gap-4 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h2 className="text-xl font-semibold text-fg">{complaint.category || 'Complaint'}</h2>
                        <p className="text-fg-2">{complaint.name || 'Unknown'}, {roleLabel(complaint.role).toLowerCase()}, {formatDateTime(complaint.createdAt)}</p>
                    </div>
                    <span className={`pill pill-${meta.tone}`}>{meta.label}</span>
                </div>
                <p className="max-w-[70ch] whitespace-pre-wrap text-fg">{complaint.description || 'No description given.'}</p>
                <div><CallButton who={roleLabel(complaint.role).toLowerCase()} phone={complaint.phone} /></div>
            </div>
            <div className="border-t border-line p-4 sm:p-5"><RideFacts record={complaint} /></div>
            <div className="border-t border-line p-4 sm:p-5">
                <Field
                    label="Reply from FirstCabs" htmlFor="complaint-reply"
                    hint={complaint.repliedAt ? `Last replied ${formatDateTime(complaint.repliedAt)} by ${complaint.repliedBy}` : 'They read this in their app.'}
                >
                    <textarea id="complaint-reply" className="field" rows={4} value={reply} onChange={(e) => setReply(e.target.value)} />
                </Field>
                <button
                    type="button" className="btn btn-primary mt-3" disabled={busy || !text || text === complaint.adminReply}
                    onClick={() => run(
                        () => replyToComplaint(complaint.id, text, actor.email || actor.uid),
                        { action: AUDIT_ACTIONS.COMPLAINT_REPLIED, metadata: { reply: text } }, 'Reply sent',
                    )}
                >
                    <Send /> {complaint.adminReply ? 'Update reply' : 'Send reply'}
                </button>
            </div>
            <div className="border-t border-line bg-raised/60 p-4 empty:hidden sm:px-5">
                <CaseSteps
                    status={complaint.status} busy={busy}
                    onStep={(to) => run(
                        () => setComplaintStatus(complaint.id, to),
                        { action: AUDIT_ACTIONS.COMPLAINT_UPDATED, metadata: { from: complaint.status, to } }, `Marked ${caseStatusMeta(to).label.toLowerCase()}`,
                    )}
                />
            </div>
        </section>
    );
}
