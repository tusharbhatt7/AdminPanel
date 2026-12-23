import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { ShieldCheck, ExternalLink, BellRing, Volume2, Check, Loader2 } from 'lucide-react';
import CallButton from '../components/CallButton';
import { PageHeader, Tabs, LoadError, Empty, Loading, Detail, RideFacts, IncidentMap } from '../components/CaseBits';
import { useSos } from '../context/sosContextObject';
import { useAuth } from '../lib/useAuth';
import { useNow } from '../lib/useNow';
import { useSelection } from '../lib/useSelection';
import { testSiren } from '../lib/siren';
import { safeUrl, coordsOf } from '../lib/contact';
import { roleLabel } from '../lib/cases';
import { formatAge, formatDateTime, toDate } from '../lib/rideStatus';
import { listenSosHistory, resolveSos } from '../services/safetyService';
import { fetchCustomerById } from '../services/customerService';
import { recordAudit, AUDIT_ACTIONS } from '../services/auditService';

export default function SafetyCompliance() {
    const { alerts, status, soundReady, armSound, acknowledge } = useSos();
    const [tab, setTab] = useState('active');
    useNow();
    useWakeLock();

    const [selected, select] = useSelection('alert', alerts);

    return (
        <div className="flex flex-col gap-4">
            <PageHeader
                title="SOS Alerts"
                aside={(
                    <div className="flex items-center gap-2">
                        <span className={`pill ${status === 'live' ? 'pill-ok' : status === 'error' ? 'pill-danger' : 'pill-warn'}`}>
                            {status === 'live' ? 'Live' : status === 'error' ? 'Not connected' : 'Connecting'}
                        </span>
                        {soundReady ? (
                            <button type="button" className="btn btn-default btn-sm" onClick={testSiren}><Volume2 className="w-3.5 h-3.5" /> Test sound</button>
                        ) : (
                            <button type="button" className="btn btn-primary btn-sm" onClick={armSound}><BellRing className="w-3.5 h-3.5" /> Turn on alarm sound</button>
                        )}
                    </div>
                )}
            >
                Riders and drivers who pressed Emergency. Keep this panel open while on safety duty.
            </PageHeader>

            <Tabs
                value={tab} onChange={setTab}
                tabs={[
                    { key: 'active', label: 'Active', count: alerts.length },
                    { key: 'resolved_by_user', label: 'Marked safe by the person' },
                    { key: 'resolved', label: 'Resolved by the team' },
                ]}
            />

            {tab !== 'active' ? <History key={tab} status={tab} /> : alerts.length === 0 ? (
                status === 'live'
                    ? <Empty icon={ShieldCheck}>No active emergencies.</Empty>
                    : status === 'error'
                        ? <LoadError what="Active alerts" error={{ message: 'Retrying every few seconds.' }} />
                        : <Loading />
            ) : (
                <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
                    <ul className="flex flex-col gap-2">
                        {alerts.map((a) => (
                            <li key={a.id}>
                                <button
                                    type="button"
                                    aria-pressed={a.id === selected.id}
                                    onClick={() => { acknowledge([a.id]); select(a.id); }}
                                    className={`w-full p-3 text-left border rounded-xl bg-surface ${a.id === selected.id ? 'border-danger' : 'border-line hover:border-line-strong'}`}
                                >
                                    <p className="text-[14px] font-semibold text-fg">{a.name || 'Unknown'}</p>
                                    <p className="text-[12px] text-fg-2">{roleLabel(a.role)} · {formatAge(a.createdAt)}</p>
                                    {!coordsOf(a) && <p className="mt-1 text-[12px] text-warn">No location shared</p>}
                                </button>
                            </li>
                        ))}
                    </ul>
                    <AlertDetail key={selected.id} alert={selected} />
                </div>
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
        <section className="flex flex-col gap-4 p-4 border rounded-xl bg-surface border-line lift">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-[18px] font-bold text-fg">{alert.name || 'Unknown'}</h2>
                    <p className="text-[13px] text-fg-2">{roleLabel(alert.role)} · raised {formatDateTime(alert.createdAt)}</p>
                </div>
                {tracking && (
                    <a href={tracking} target="_blank" rel="noopener noreferrer" className="btn btn-default btn-sm">
                        <ExternalLink className="w-3.5 h-3.5" /> Open live tracking
                    </a>
                )}
            </div>

            <div className="flex flex-wrap gap-2">
                <CallButton who={roleLabel(alert.role).toLowerCase()} phone={alert.phone} primary />
                {other && <CallButton who={other.who} phone={other.phone} loading={other.loading} />}
            </div>

            <div>
                <IncidentMap record={alert} fixAt={toDate(alert.locationUpdatedAt)?.getTime() ?? null} className="h-80" />
                {coordsOf(alert) && (
                    <p className="mt-1.5 text-[12px] text-fg-3">
                        Position updated {formatAge(alert.locationUpdatedAt)}
                        {Number.isFinite(alert.accuracy) && `, accurate to about ${Math.round(alert.accuracy)} m`}
                    </p>
                )}
            </div>

            <Recordings items={alert.recordings} />
            <RideFacts record={alert} />
            <Detail label="Device" value={alert.platform} />

            {!resolving ? (
                <button type="button" className="btn btn-primary w-fit" onClick={() => setResolving(true)}><Check className="w-4 h-4" /> Resolve</button>
            ) : (
                <div className="pt-4 border-t border-line">
                    <label className="field-label" htmlFor="sos-note">Note (optional)</label>
                    <textarea id="sos-note" className="field" rows={3} value={note} autoFocus onChange={(e) => setNote(e.target.value)} placeholder="What happened and what was done" />
                    <p className="mt-1 text-[12px] text-fg-3">Resolving stops the app from sending any more location updates.</p>
                    <div className="flex justify-end gap-2 mt-3">
                        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setResolving(false)}>Cancel</button>
                        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={resolve}>
                            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Resolve alert
                        </button>
                    </div>
                </div>
            )}
        </section>
    );
}

function Recordings({ items }) {
    const list = Array.isArray(items) ? items.filter((r) => safeUrl(r?.url)) : [];
    if (!list.length) return null;
    return (
        <div>
            <p className="mb-2 eyebrow">Voice recordings</p>
            <ul className="flex flex-col gap-2">
                {list.map((r, i) => (
                    <li key={r.storagePath || r.url} className="flex flex-wrap items-center gap-3">
                        <audio controls preload="none" src={safeUrl(r.url)} aria-label={`Recording ${i + 1}`} />
                        <span className="text-[12px] text-fg-3">
                            {formatDateTime(r.startedAt)}{Number.isFinite(r.durationSec) && ` · ${Math.round(r.durationSec)}s`}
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
    if (!rows) return <Loading />;
    if (!rows.length) return <Empty icon={ShieldCheck}>Nothing here yet.</Empty>;
    return (
        <ul className="flex flex-col gap-2">
            {rows.map((a) => (
                <li key={a.id}>
                    <details className="p-4 border rounded-xl bg-surface border-line">
                        <summary className="cursor-pointer text-[14px] text-fg">
                            <span className="font-semibold">{a.name || 'Unknown'}</span>
                            <span className="text-fg-2"> · {roleLabel(a.role)} · {formatDateTime(a.createdAt)}</span>
                        </summary>
                        <div className="flex flex-col gap-4 mt-4">
                            <div className="flex flex-wrap gap-2"><CallButton who={roleLabel(a.role).toLowerCase()} phone={a.phone} /></div>
                            <div className="grid gap-3 sm:grid-cols-3">
                                <Detail label="Resolved by" value={status === 'resolved' ? a.resolvedBy : null} />
                                <Detail label="Closed at" value={a.resolvedAt ? formatDateTime(a.resolvedAt) : null} />
                                <Detail label="Note" value={a.adminNote} />
                            </div>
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
