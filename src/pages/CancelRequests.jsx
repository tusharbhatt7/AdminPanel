import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Check, ShieldCheck, X } from 'lucide-react';
import CallButton from '../components/CallButton';
import { Banner, Empty, Fact, Field, LoadError, PageHeader, SkeletonCards, Spinner } from '../components/ui';
import { useAuth } from '../lib/useAuth';
import { useNow } from '../lib/useNow';
import { plainOrNull } from '../lib/pii';
import { shortRideId } from '../lib/activeRides';
import { vehicleLabel } from '../lib/vehicles';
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
        <div className="flex flex-col gap-5">
            <PageHeader title="Cancel requests">Drivers asking to cancel mid-trip. They are still on the trip and were told the team will call.</PageHeader>
            {error ? <LoadError what="Cancel requests" error={error} />
                : !rows ? <SkeletonCards className="h-48" />
                    : !rows.length ? <div className="card"><Empty icon={ShieldCheck} title="No drivers are waiting" /></div>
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
        <section className="card overflow-hidden">
            <div className="flex flex-col gap-4 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                    <div>
                        <h2 className="text-lg font-semibold text-fg">{request.reasonLabel || REASONS[request.reason] || 'No reason given'}</h2>
                        <Link to={`/rides?ride=${request.id}`} title={request.id} className="link font-mono text-xs">{shortRideId(request.id)}</Link>
                    </div>
                    <p className="text-sm text-fg-2" title={formatDateTime(request.createdAt)}>
                        Waiting <strong className="font-semibold text-warn">{waited(request.createdAt, now)}</strong>
                    </p>
                </div>
                {request.otherMessage && <blockquote className="rounded-lg bg-raised px-3.5 py-3 whitespace-pre-wrap text-fg">“{request.otherMessage}”</blockquote>}
                <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    <Fact label="Driver" value={driverName} />
                    <Fact label="Customer" value={plainOrNull(request.userName) || plainOrNull(people?.customer?.name) || 'Unknown'} />
                    <Fact label="Service" value={vehicleLabel(request.serviceType)} />
                    <Fact label="Trip stage when sent" value={request.rideStatus ? statusLabel(request.rideStatus) : null} />
                </dl>
                <div className="flex flex-wrap gap-2.5 max-sm:flex-col">
                    <CallButton who="driver" phone={driverPhone} loading={!people} />
                    <CallButton who="customer" phone={customerPhone} loading={!people} />
                </div>
                {rideOver && (
                    <Banner tone="warn">
                        {ride ? `This ride is already ${statusLabel(ride.status).toLowerCase()}. Check before approving.` : 'The ride record no longer exists.'}
                    </Banner>
                )}
            </div>

            <div className="border-t border-line bg-raised/60 p-4 sm:px-5">
                {!mode ? (
                    <div className="flex flex-wrap justify-end gap-2">
                        <button type="button" className="btn btn-danger" onClick={() => setMode('reject')}><X /> Reject</button>
                        <button type="button" className="btn btn-primary" onClick={() => setMode('approve')}><Check /> Approve</button>
                    </div>
                ) : (
                    <>
                        {mode === 'approve' ? <p className="text-sm text-fg-2">This cancels the ride for both the driver and the customer.</p> : (
                            <Field label="Why the trip should continue" htmlFor={`rej-${request.id}`} hint="The driver is told to continue and may send a new request.">
                                <input id={`rej-${request.id}`} className="field" autoFocus value={note} onChange={(e) => setNote(e.target.value)} />
                            </Field>
                        )}
                        <div className="mt-3 flex flex-wrap justify-end gap-2">
                            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setMode(null)}>Back</button>
                            <button type="button" className={`btn ${mode === 'approve' ? 'btn-primary' : 'btn-alarm'}`} disabled={busy || (mode === 'reject' && !note.trim())} onClick={submit}>
                                {busy && <Spinner />}{mode === 'approve' ? 'Approve and cancel ride' : 'Reject request'}
                            </button>
                        </div>
                    </>
                )}
            </div>
        </section>
    );
}
