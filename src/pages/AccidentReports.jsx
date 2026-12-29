import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { ShieldCheck, HeartPulse } from 'lucide-react';
import CallButton from '../components/CallButton';
import CaseSteps from '../components/CaseSteps';
import { CaseColumns, CaseItem, IncidentMap, RideFacts } from '../components/CaseBits';
import { Empty, Field, LoadError, PageHeader, SkeletonCards } from '../components/ui';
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
    const { selected, select, chosen, unchoose } = useSelection('report', rows);

    return (
        <div className="flex flex-col gap-5">
            <PageHeader title="Accident reports">Filed by riders and drivers. Open reports come first.</PageHeader>
            {error && <LoadError what="Some reports" error={error} />}
            {loading ? <SkeletonCards /> : !rows.length ? (
                !error && <div className="card"><Empty icon={ShieldCheck} title="No accident reports" /></div>
            ) : (
                <CaseColumns
                    showCase={chosen} onBack={unchoose} backLabel="All reports"
                    list={(
                        <>
                            {rows.map((r) => {
                                const meta = caseStatusMeta(r.status);
                                return (
                                    <CaseItem key={r.id} selected={r.id === selected.id} onSelect={() => select(r.id)}>
                                        <span className="flex items-center justify-between gap-2">
                                            <span className="truncate font-semibold text-fg">{r.name || 'Unknown'}</span>
                                            <span className={`pill pill-${meta.tone}`}>{meta.label}</span>
                                        </span>
                                        <span className="block text-sm text-fg-2">{roleLabel(r.role)}, {formatAge(r.createdAt)}</span>
                                        {r.anyoneInjured === true && (
                                            <span className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-danger">
                                                <HeartPulse className="size-4" aria-hidden="true" /> Someone is injured
                                            </span>
                                        )}
                                    </CaseItem>
                                );
                            })}
                            {hasMore && <button type="button" className="btn btn-default" onClick={loadMore}>Load older reports</button>}
                        </>
                    )}
                >
                    <ReportDetail key={selected.id} report={selected} />
                </CaseColumns>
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
        <section className="card overflow-hidden">
            <div className="flex flex-col gap-4 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h2 className="text-xl font-semibold text-fg">{report.name || 'Unknown'}</h2>
                        <p className="text-fg-2">{roleLabel(report.role)}, {formatDateTime(report.createdAt)}</p>
                    </div>
                    <span className={`pill pill-${meta.tone}`}>{meta.label}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                    <span className={`pill pill-tag ${report.anyoneInjured ? 'pill-danger' : 'pill-neutral'}`}>{report.anyoneInjured ? 'Someone injured' : 'No injuries reported'}</span>
                    <span className={`pill pill-tag ${report.vehicleDamaged ? 'pill-warn' : 'pill-neutral'}`}>{report.vehicleDamaged ? 'Vehicle damaged' : 'No vehicle damage'}</span>
                </div>
                <p className="max-w-[70ch] whitespace-pre-wrap text-fg">{report.description || 'No description given.'}</p>
                <div><CallButton who={roleLabel(report.role).toLowerCase()} phone={report.phone} primary /></div>
            </div>
            <div className="border-t border-line"><IncidentMap record={report} /></div>
            <div className="border-t border-line p-4 sm:p-5"><RideFacts record={report} /></div>
            <div className="border-t border-line p-4 sm:p-5">
                <Field label="Internal note" htmlFor="accident-note" hint="Only the admin team sees this.">
                    <textarea id="accident-note" className="field" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>
                <button type="button" className="btn btn-default mt-3" disabled={busy || !noteChanged} onClick={() => save({ adminNote: note.trim() }, 'Note saved')}>Save note</button>
            </div>
            <div className="border-t border-line bg-raised/60 p-4 empty:hidden sm:px-5">
                <CaseSteps
                    status={report.status} busy={busy}
                    // An unsaved note goes with the status change rather than being lost.
                    onStep={(status) => save({ status, ...(noteChanged ? { adminNote: note.trim() } : {}) }, `Marked ${caseStatusMeta(status).label.toLowerCase()}`)}
                />
            </div>
        </section>
    );
}
