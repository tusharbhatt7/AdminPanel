import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { ShieldCheck, HeartPulse } from 'lucide-react';
import CallButton from '../components/CallButton';
import CaseSteps from '../components/CaseSteps';
import { PageHeader, LoadError, Empty, Loading, RideFacts, IncidentMap } from '../components/CaseBits';
import { useAuth } from '../lib/useAuth';
import { useCases } from '../lib/useCases';
import { useNow } from '../lib/useNow';
import { useSelection } from '../lib/useSelection';
import { caseStatusMeta, roleLabel } from '../lib/cases';
import { formatAge, formatDateTime } from '../lib/rideStatus';
import { updateAccident } from '../services/safetyService';
import { recordAudit, AUDIT_ACTIONS } from '../services/auditService';

export default function AccidentReports() {
    const { unresolved, finished, loading, error, hasMore, loadMore } = useCases('accident_reports');
    useNow();

    const rows = [...unresolved, ...finished];
    const [selected, select] = useSelection('report', rows);

    return (
        <div className="flex flex-col gap-4">
            <PageHeader title="Accident Reports">Filed by riders and drivers. Open reports come first.</PageHeader>
            {error && <LoadError what="Some reports" error={error} />}
            {loading ? <Loading /> : !rows.length ? (!error && <Empty icon={ShieldCheck}>No accident reports.</Empty>) : (
                <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
                    <div className="flex flex-col gap-2">
                        {rows.map((r) => {
                            const meta = caseStatusMeta(r.status);
                            const injured = r.anyoneInjured === true;
                            return (
                                <button
                                    key={r.id} type="button" aria-pressed={r.id === selected.id}
                                    onClick={() => select(r.id)}
                                    className={`p-3 text-left border rounded-xl ${injured ? 'bg-danger-soft' : 'bg-surface'} ${
                                        r.id === selected.id ? 'border-brand' : injured ? 'border-danger/40' : 'border-line'}`}
                                >
                                    <span className="flex items-center justify-between gap-2">
                                        <span className="text-[14px] font-semibold text-fg truncate">{r.name || 'Unknown'}</span>
                                        <span className={`pill pill-${meta.tone}`}>{meta.label}</span>
                                    </span>
                                    <span className="block text-[12px] text-fg-2">{roleLabel(r.role)} · {formatAge(r.createdAt)}</span>
                                    {injured && <span className="flex items-center gap-1 mt-1 text-[12px] font-semibold text-danger"><HeartPulse className="w-3.5 h-3.5" /> Someone is injured</span>}
                                </button>
                            );
                        })}
                        {hasMore && <button type="button" className="btn btn-default btn-sm" onClick={loadMore}>Load older reports</button>}
                    </div>
                    <ReportDetail key={selected.id} report={selected} />
                </div>
            )}
        </div>
    );
}

function ReportDetail({ report }) {
    const { actor } = useAuth();
    const [note, setNote] = useState(report.adminNote ?? '');
    const [busy, setBusy] = useState(false);
    const meta = caseStatusMeta(report.status);
    const noteChanged = note.trim() !== (report.adminNote ?? '');

    const save = async (patch, message) => {
        setBusy(true);
        try {
            await updateAccident(report.id, patch);
            await recordAudit({
                actor, action: AUDIT_ACTIONS.ACCIDENT_UPDATED, targetType: 'accident_report', targetId: report.id,
                targetLabel: report.name || report.id,
                metadata: { from: report.status, to: patch.status, noteChanged: 'adminNote' in patch },
            });
            toast.success(message);
        } catch (e) {
            console.error('Accident update failed:', e);
            toast.error(e?.code === 'permission-denied'
                ? 'Not saved. Someone may have already moved this report on.' : 'Not saved. Check the connection and try again.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <section className="flex flex-col gap-4 p-4 border rounded-xl bg-surface border-line lift">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-[18px] font-bold text-fg">{report.name || 'Unknown'}</h2>
                    <p className="text-[13px] text-fg-2">{roleLabel(report.role)} · {formatDateTime(report.createdAt)}</p>
                </div>
                <span className={`pill pill-${meta.tone}`}>{meta.label}</span>
            </div>
            <div className="flex flex-wrap gap-2">
                <span className={`pill ${report.anyoneInjured ? 'pill-danger' : 'pill-neutral'}`}>{report.anyoneInjured ? 'Someone injured' : 'No injuries reported'}</span>
                <span className={`pill ${report.vehicleDamaged ? 'pill-warn' : 'pill-neutral'}`}>{report.vehicleDamaged ? 'Vehicle damaged' : 'No vehicle damage'}</span>
            </div>
            <p className="text-[14px] leading-relaxed whitespace-pre-wrap text-fg">{report.description || 'No description given.'}</p>
            <CallButton who={roleLabel(report.role).toLowerCase()} phone={report.phone} primary />
            <IncidentMap record={report} />
            <RideFacts record={report} />
            <div className="pt-4 border-t border-line">
                <label className="field-label" htmlFor="accident-note">Internal note</label>
                <textarea id="accident-note" className="field" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Only the admin team sees this" />
                <button type="button" className="mt-2 btn btn-default btn-sm" disabled={busy || !noteChanged} onClick={() => save({ adminNote: note.trim() }, 'Note saved')}>Save note</button>
            </div>
            <CaseSteps
                status={report.status} busy={busy}
                // An unsaved note goes with the status change rather than being lost.
                onStep={(status) => save({ status, ...(noteChanged ? { adminNote: note.trim() } : {}) }, `Marked ${caseStatusMeta(status).label.toLowerCase()}`)}
            />
        </section>
    );
}
