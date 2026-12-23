import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Check, X, ShieldCheck, AlertTriangle, Loader2 } from 'lucide-react';
import CallButton from '../components/CallButton';
import { PageHeader, LoadError, Empty, Loading, Detail } from '../components/CaseBits';
import { useAuth } from '../lib/useAuth';
import { useNow } from '../lib/useNow';
import { plainOrNull } from '../lib/pii';
import { dialable } from '../lib/contact';
import { ACTIVE_STATUSES, formatDateTime, statusLabel, toDate } from '../lib/rideStatus';
import { listenPendingCancelRequests, listenRide, reviewCancelRequest } from '../services/safetyService';
import { fetchCustomerById } from '../services/customerService';
import { fetchDriverBalance } from '../services/walletService';
import { recordAudit, AUDIT_ACTIONS } from '../services/auditService';

const REASONS = {
    customer_unreachable: 'Customer unreachable', vehicle_issue: 'Vehicle issue', emergency: 'Emergency',
    wrong_pickup: 'Wrong pickup', safety_concern: 'Safety concern', other: 'Other',
};

const waited = (since, now) => {
    const from = toDate(since)?.getTime();
    if (!from) return 'unknown time';
    const mins = Math.max(0, Math.floor((now - from) / 60000));
    if (mins < 1) return 'under a minute';
    if (mins < 60) return `${mins} min`;
    const hours = Math.floor(mins / 60);
    return hours < 24 ? `${hours} h ${mins % 60} min` : `${Math.floor(hours / 24)} days`;
};

export default function CancelRequests() {
    const [rows, setRows] = useState(null);
    const [error, setError] = useState(null);
    const now = useNow();
    useEffect(() => listenPendingCancelRequests(setRows, setError), []);

    return (
        <div className="flex flex-col gap-4">
            <PageHeader title="Driver Cancel Requests">Drivers asking to cancel mid-trip. They are still on the trip and were told the team will call.</PageHeader>
            {error ? <LoadError what="Cancel requests" error={error} />
                : !rows ? <Loading />
                    : !rows.length ? <Empty icon={ShieldCheck}>No drivers are waiting.</Empty>
                        : rows.map((r) => <RequestCard key={r.id} request={r} now={now} />)}
        </div>
    );
}

function RequestCard({ request, now }) {
    const { actor } = useAuth();
    const [ride, setRide] = useState(undefined);
    const [people, setPeople] = useState(null);
    const [mode, setMode] = useState(null);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => listenRide(request.id, setRide, () => setRide(undefined)), [request.id]);

    useEffect(() => {
        let cancelled = false;
        Promise.all([
            request.driverId ? fetchDriverBalance(request.driverId).catch(() => null) : null,
            fetchCustomerById(request.userId),
        ]).then(([driver, customer]) => { if (!cancelled) setPeople({ driver, customer }); });
        return () => { cancelled = true; };
    }, [request.driverId, request.userId]);

    // The profile is the source, but it is encrypted for drivers. The ride may
    // carry a readable copy.
    const driverPhone = [people?.driver?.phone, ride?.driverPhone].find((p) => dialable(p).state === 'ok') ?? people?.driver?.phone;
    const customerPhone = [people?.customer?.phone, ride?.userPhone].find((p) => dialable(p).state === 'ok') ?? people?.customer?.phone;

    const rideOver = ride === null || (ride && !ACTIVE_STATUSES.includes(ride.status));
    const driverName = plainOrNull(request.driverName) || 'Unknown driver';

    const submit = async () => {
        const approve = mode === 'approve';
        setBusy(true);
        try {
            await reviewCancelRequest(request.id, { approve, reviewedBy: actor.email || actor.uid, rejectionNote: note.trim() });
            await recordAudit({
                actor, action: approve ? AUDIT_ACTIONS.CANCEL_REQUEST_APPROVED : AUDIT_ACTIONS.CANCEL_REQUEST_REJECTED,
                targetType: 'ride_cancel_request', targetId: request.id, targetLabel: driverName,
                metadata: { reason: request.reason, rejectionNote: approve ? undefined : note.trim() },
            });
            toast.success(approve ? 'Approved. The ride is being cancelled.' : 'Rejected. The driver was told to continue.');
        } catch (e) {
            console.error('Cancel review failed:', e);
            toast.error(e?.code === 'permission-denied'
                ? 'Not saved. This request may have already been reviewed.' : 'Not saved. Check the connection and try again.');
            setBusy(false);
        }
    };

    return (
        <section className="flex flex-col gap-4 p-4 border rounded-xl bg-surface border-line lift">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-[16px] font-bold text-fg">{request.reasonLabel || REASONS[request.reason] || 'No reason given'}</h2>
                    <Link to={`/rides?ride=${request.id}`} className="font-mono text-[12px] text-link hover:underline">Ride {request.id}</Link>
                </div>
                <p className="text-[13px] text-fg-2" title={formatDateTime(request.createdAt)}>Waiting <strong className="text-warn">{waited(request.createdAt, now)}</strong></p>
            </div>
            {request.otherMessage && <p className="p-3 text-[14px] rounded-lg whitespace-pre-wrap bg-raised text-fg">“{request.otherMessage}”</p>}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Detail label="Driver" value={driverName} />
                <Detail label="Customer" value={plainOrNull(request.userName) || plainOrNull(people?.customer?.name) || 'Unknown'} />
                <Detail label="Service" value={request.serviceType} />
                <Detail label="Trip stage when sent" value={request.rideStatus ? statusLabel(request.rideStatus) : null} />
            </div>
            <div className="flex flex-wrap gap-2">
                <CallButton who="driver" phone={driverPhone} loading={!people} primary />
                <CallButton who="customer" phone={customerPhone} loading={!people} />
            </div>
            {rideOver && (
                <p className="flex items-start gap-2 p-3 text-[13px] border rounded-lg border-warn/40 bg-warn-soft text-fg-2">
                    <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-warn" />
                    {ride ? `This ride is already ${statusLabel(ride.status).toLowerCase()}. Check before approving.` : 'The ride record no longer exists.'}
                </p>
            )}
            {!mode ? (
                <div className="flex gap-2">
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => setMode('approve')}><Check className="w-3.5 h-3.5" /> Approve</button>
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => setMode('reject')}><X className="w-3.5 h-3.5" /> Reject</button>
                </div>
            ) : (
                <div className="pt-4 border-t border-line">
                    {mode === 'approve' ? <p className="text-[13px] text-fg-2">This cancels the ride for both the driver and the customer.</p> : (
                        <>
                            <label className="field-label" htmlFor={`rej-${request.id}`}>Why the trip should continue</label>
                            <input id={`rej-${request.id}`} className="field" autoFocus value={note} onChange={(e) => setNote(e.target.value)} />
                            <p className="mt-1 text-[12px] text-fg-3">The driver is told to continue and may send a new request.</p>
                        </>
                    )}
                    <div className="flex justify-end gap-2 mt-3">
                        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setMode(null)}>Back</button>
                        <button type="button" className={`btn btn-sm ${mode === 'approve' ? 'btn-primary' : 'btn-danger'}`} disabled={busy || (mode === 'reject' && !note.trim())} onClick={submit}>
                            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}{mode === 'approve' ? 'Approve and cancel ride' : 'Reject request'}
                        </button>
                    </div>
                </div>
            )}
        </section>
    );
}
