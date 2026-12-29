import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { BellRing, Check, ChevronDown, ExternalLink, ShieldCheck, Volume2 } from 'lucide-react';
import CallButton from '../components/CallButton';
import { CaseColumns, CaseItem, IncidentMap, RideFacts } from '../components/CaseBits';
import { Avatar, Empty, Fact, Field, LoadError, PageHeader, SkeletonCards, Spinner, Tabs } from '../components/ui';
import { useSos } from '../context/sosContextObject';
import { useAuth } from '../lib/useAuth';
import { useNow } from '../lib/useNow';
import { useSelection } from '../lib/useSelection';
import { testSiren } from '../lib/siren';
import { safeUrl, coordsOf } from '../lib/contact';
import { roleLabel } from '../lib/cases';
import { plainOrNull } from '../lib/pii';
import { formatAge, formatDateTime, toDate } from '../lib/rideStatus';
import { listenSosHistory, resolveSos } from '../services/safetyService';
import { fetchCustomerById } from '../services/customerService';
import { recordAudit, AUDIT_ACTIONS } from '../services/auditService';

const PLATFORM = { android: 'Android', ios: 'iPhone' };

const Connection = ({ status }) => {
    if (status === 'live') return <span className="live px-1.5">Live</span>;
    return <span className={`pill ${status === 'error' ? 'pill-danger' : 'pill-warn'}`}>{status === 'error' ? 'Not connected' : 'Connecting'}</span>;
};

/** Who the person is travelling with, in a few words. */
const companion = (alert) => {
    if (!alert.rideId) return 'Not on a ride';
    const other = plainOrNull(alert.role === 'driver' ? alert.customerName : alert.driverName);
    return other ? `On a ride with ${other}` : 'On a ride';
};

export default function SafetyCompliance() {
    const { alerts, status, soundReady, armSound, acknowledge } = useSos();
    const [tab, setTab] = useState('active');
    useNow();
    useWakeLock();

    const { selected, select, chosen, unchoose } = useSelection('alert', alerts);

    return (
        <div className="flex flex-col gap-5">
            <PageHeader
                title="SOS alerts"
                actions={(
                    <>
                        <Connection status={status} />
                        {soundReady
                            ? <button type="button" className="btn btn-default" onClick={testSiren}><Volume2 /> Test sound</button>
                            : <button type="button" className="btn btn-primary" onClick={armSound}><BellRing /> Turn on alarm sound</button>}
                    </>
                )}
            >
                Riders and drivers who pressed Emergency. Keep this panel open while on safety duty.
            </PageHeader>

            <Tabs
                label="Alerts" value={tab} onChange={setTab}
                tabs={[
                    { key: 'active', label: 'Active', count: alerts.length, tone: alerts.length ? 'danger' : undefined },
                    { key: 'resolved_by_user', label: 'Marked safe by the person' },
                    { key: 'resolved', label: 'Resolved by the team' },
                ]}
            />

            {tab !== 'active' ? <History key={tab} status={tab} /> : alerts.length === 0 ? (
                status === 'live'
                    ? <div className="card"><Empty icon={ShieldCheck} title="No active emergencies">An alarm sounds on every page when someone needs help.</Empty></div>
                    : status === 'error'
                        ? <LoadError what="Active alerts" error={{ message: 'Retrying every few seconds.' }} />
                        : <SkeletonCards />
            ) : (
                <CaseColumns
                    showCase={chosen} onBack={unchoose} backLabel="All active alerts"
                    list={alerts.map((a) => (
                        <CaseItem key={a.id} alarm selected={a.id === selected.id} onSelect={() => { acknowledge([a.id]); select(a.id); }}>
                            <span className="flex items-center gap-3">
                                <Avatar name={a.name} size={40} className="bg-danger-soft text-danger" />
                                <span className="min-w-0">
                                    <span className="block truncate font-semibold text-fg">{a.name || 'Unknown'}</span>
                                    <span className="block text-sm text-fg-2">{roleLabel(a.role)}, {formatAge(a.createdAt)}</span>
                                    {coordsOf(a)
                                        ? <span className="block truncate text-xs text-fg-3">{companion(a)}</span>
                                        : <span className="block text-xs text-warn">No location shared</span>}
                                </span>
                            </span>
                        </CaseItem>
                    ))}
                >
                    <AlertDetail key={selected.id} alert={selected} />
                </CaseColumns>
            )}
        </div>
    );
}

function AlertDetail({ alert }) {
    const { actor } = useAuth();
    const other = useOtherParty(alert);
    const [resolving, setResolving] = useState(false);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const tracking = safeUrl(alert.trackingUrl);

    const resolve = async () => {
        setBusy(true);
        try {
            await resolveSos(alert.id, { resolvedBy: actor.email || actor.uid, adminNote: note.trim() });
            await recordAudit({
                actor, action: AUDIT_ACTIONS.SOS_RESOLVED, targetType: 'sos_alert', targetId: alert.id,
                targetLabel: alert.name || alert.id, metadata: { role: alert.role, rideId: alert.rideId, note: note.trim() || undefined },
            });
            toast.success('Alert resolved');
        } catch (e) {
            console.error('Resolve failed:', e);
            toast.error(e?.code === 'permission-denied'
                ? 'Not resolved. The person may have just marked themselves safe, or the rules refused it.'
                : 'Not resolved. Check the connection and try again.');
            setBusy(false);
        }
    };

    return (
        <section className="card overflow-hidden">
            <div className="flex flex-col gap-4 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h2 className="text-xl font-semibold text-fg">{alert.name || 'Unknown'}</h2>
                        <p className="text-fg-2">{roleLabel(alert.role)}, raised {formatDateTime(alert.createdAt)}</p>
                    </div>
                    {tracking && (
                        <a href={tracking} target="_blank" rel="noopener noreferrer" className="btn btn-default"><ExternalLink /> Open live tracking</a>
                    )}
                </div>
                <div className="flex flex-wrap gap-2.5 max-sm:flex-col">
                    <CallButton who={roleLabel(alert.role).toLowerCase()} phone={alert.phone} primary size="lg" />
                    {other && <CallButton who={other.who} phone={other.phone} loading={other.loading} size="lg" />}
                </div>
            </div>

            <div className="border-t border-line">
                <IncidentMap record={alert} fixAt={toDate(alert.locationUpdatedAt)?.getTime() ?? null} className="h-80" />
                {coordsOf(alert) && (
                    <p className="border-t border-line px-4 py-2.5 text-sm text-fg-2 sm:px-5">
                        Position updated {formatAge(alert.locationUpdatedAt)}
                        {Number.isFinite(alert.accuracy) && `, accurate to about ${Math.round(alert.accuracy)} m`}
                    </p>
                )}
            </div>

            <div className="flex flex-col gap-5 border-t border-line p-4 sm:p-5">
                <Recordings items={alert.recordings} />
                <RideFacts record={alert}><Fact label="Device" value={PLATFORM[alert.platform] ?? alert.platform} /></RideFacts>
            </div>

            <div className="border-t border-line bg-raised/60 p-4 sm:p-5">
                {!resolving ? (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-sm text-fg-2">Resolve this once the person is safe.</p>
                        <button type="button" className="btn btn-primary" onClick={() => setResolving(true)}><Check /> Resolve</button>
                    </div>
                ) : (
                    <>
                        <Field label="Note (optional)" htmlFor="sos-note">
                            <textarea id="sos-note" className="field" rows={3} value={note} autoFocus onChange={(e) => setNote(e.target.value)} placeholder="What happened and what was done" />
                        </Field>
                        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                            <p className="mr-auto text-sm text-fg-2">Resolving stops the app from sending any more location updates.</p>
                            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setResolving(false)}>Cancel</button>
                            <button type="button" className="btn btn-primary" disabled={busy} onClick={resolve}>{busy ? <Spinner /> : <Check />} Resolve alert</button>
                        </div>
                    </>
                )}
            </div>
        </section>
    );
}

function Recordings({ items }) {
    const list = Array.isArray(items) ? items.filter((r) => safeUrl(r?.url)) : [];
    if (!list.length) return null;
    return (
        <div>
            <h3 className="label mb-2">Voice recordings</h3>
            <ul className="flex flex-col gap-2">
                {list.map((r, i) => (
                    <li key={r.storagePath || r.url} className="flex flex-wrap items-center gap-3">
                        <audio controls preload="none" src={safeUrl(r.url)} aria-label={`Recording ${i + 1}`} className="h-10 max-w-full" />
                        <span className="text-sm text-fg-2">
                            {formatDateTime(r.startedAt)}{Number.isFinite(r.durationSec) && `, ${Math.round(r.durationSec)} seconds`}
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

/**
 * The other person on the ride. A rider's alert carries the driver's number;
 * a driver's alert carries only the rider's id, so theirs is looked up.
 */
function useOtherParty(alert) {
    const lookupId = alert.role === 'driver' ? alert.customerId : null;
    const [found, setFound] = useState({ id: null, phone: null });

    useEffect(() => {
        if (!lookupId) return undefined;
        let cancelled = false;
        fetchCustomerById(lookupId).then((c) => { if (!cancelled) setFound({ id: lookupId, phone: c?.phone ?? null }); });
        return () => { cancelled = true; };
    }, [lookupId]);

    if (lookupId) return { who: 'rider', phone: found.phone, loading: found.id !== lookupId };
    if (alert.role !== 'driver' && (alert.driverId || alert.driverPhone)) return { who: 'driver', phone: alert.driverPhone };
    return null;
}

function History({ status }) {
    const [rows, setRows] = useState(null);
    const [error, setError] = useState(null);
    useEffect(() => listenSosHistory(status, setRows, setError), [status]);

    if (error) return <LoadError what="Alert history" error={error} />;
    if (!rows) return <SkeletonCards />;
    if (!rows.length) return <div className="card"><Empty icon={ShieldCheck} title="Nothing here yet" /></div>;
    return (
        <ul className="card divide-y divide-line overflow-hidden">
            {rows.map((a) => (
                <li key={a.id}>
                    <details className="group">
                        <summary className="flex list-none items-center gap-3 px-4 py-3.5 -outline-offset-2 hover:bg-hover sm:px-5 [&::-webkit-details-marker]:hidden">
                            <Avatar name={a.name} />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium text-fg">{a.name || 'Unknown'}</span>
                                <span className="block text-xs text-fg-2">{roleLabel(a.role)}, {formatDateTime(a.createdAt)}</span>
                            </span>
                            <ChevronDown className="size-4 shrink-0 text-fg-3 transition-transform duration-150 group-open:rotate-180" aria-hidden="true" />
                        </summary>
                        <div className="flex flex-col gap-4 px-4 pt-1 pb-5 sm:px-5">
                            <div><CallButton who={roleLabel(a.role).toLowerCase()} phone={a.phone} /></div>
                            <dl className="grid grid-cols-2 gap-4 empty:hidden sm:grid-cols-3">
                                <Fact label="Resolved by" value={status === 'resolved' ? a.resolvedBy : null} />
                                <Fact label="Closed" value={a.resolvedAt ? formatDateTime(a.resolvedAt) : null} />
                                <Fact label="Note" value={a.adminNote} className="max-sm:col-span-2" />
                            </dl>
                            <Recordings items={a.recordings} />
                            <RideFacts record={a} />
                        </div>
                    </details>
                </li>
            ))}
        </ul>
    );
}

/** Keeps the display awake while the SOS screen is open. */
function useWakeLock() {
    useEffect(() => {
        if (!('wakeLock' in navigator)) return undefined;
        let lock = null;
        let ended = false;
        // The browser drops the lock whenever the tab is hidden, so it is taken
        // again each time the tab comes back.
        const acquire = async () => {
            if (document.visibilityState !== 'visible') return;
            try {
                const next = await navigator.wakeLock.request('screen');
                if (ended) next.release(); else lock = next;
            } catch { /* Refused on low battery; the alarm does not depend on it. */ }
        };
        acquire();
        document.addEventListener('visibilitychange', acquire);
        return () => { ended = true; document.removeEventListener('visibilitychange', acquire); lock?.release(); };
    }, []);
}
