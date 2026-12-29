import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BellRing, MapPin, MapPinOff, Siren, VolumeX, WifiOff } from 'lucide-react';
import { SosContext } from './sosContextObject';
import { Avatar } from '../components/ui';
import { useAuth } from '../lib/useAuth';
import { useOverlay } from '../lib/useOverlay';
import { coordsOf } from '../lib/contact';
import { PERMISSIONS } from '../lib/roles';
import { listenActiveSos } from '../services/safetyService';
import { enableSound, isSoundReady, onSoundStateChange, startSiren, stopSiren } from '../lib/siren';
import { roleLabel } from '../lib/cases';
import { formatAge } from '../lib/rideStatus';

const RETRY_MS = 5000;

/**
 * The SOS feed and its alarm.
 *
 * Mounted in the layout rather than on the SOS page: an emergency has to reach
 * whoever is on duty while they are looking at something else. The siren runs
 * until every active alert has been acknowledged in this tab, so alerts already
 * waiting when the panel opens sound too.
 */
export function SosProvider({ children }) {
    const { can } = useAuth();
    const enabled = can(PERMISSIONS.SAFETY_MANAGE);
    const navigate = useNavigate();

    const [alerts, setAlerts] = useState([]);
    const [status, setStatus] = useState('connecting');
    const [acknowledged, setAcknowledged] = useState(() => new Set());
    const [soundReady, setSoundReady] = useState(isSoundReady);
    const [attempt, setAttempt] = useState(0);
    const notified = useRef(new Set());

    useEffect(() => {
        if (!enabled) return undefined;
        let retry;
        const stop = listenActiveSos(
            (rows, { fromCache }) => { setAlerts(rows); setStatus(fromCache ? 'connecting' : 'live'); },
            // A listener that errors is finished for good. Without a retry one
            // blip would leave a duty screen looking calm and receiving nothing.
            () => { setStatus('error'); retry = setTimeout(() => setAttempt((n) => n + 1), RETRY_MS); },
        );
        return () => { stop(); clearTimeout(retry); };
    }, [enabled, attempt]);

    useEffect(() => onSoundStateChange(() => setSoundReady(isSoundReady())), []);

    const ringing = useMemo(
        () => (enabled ? alerts.filter((a) => !acknowledged.has(a.id)) : []),
        [enabled, alerts, acknowledged],
    );
    const shouldRing = ringing.length > 0;

    useEffect(() => {
        if (!shouldRing) return undefined;
        startSiren();
        // Works without a click when the browser already trusts this site.
        enableSound().then(() => setSoundReady(isSoundReady()));
        return stopSiren;
    }, [shouldRing]);

    // A desktop notification reaches someone in another window or app.
    useEffect(() => {
        if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
        for (const a of ringing) {
            if (notified.current.has(a.id)) continue;
            notified.current.add(a.id);
            const note = new Notification('SOS emergency', {
                body: `${a.name || 'Unknown'} (${roleLabel(a.role)}) needs help`, tag: a.id, requireInteraction: true,
            });
            note.onclick = () => { window.focus(); note.close(); };
        }
    }, [ringing]);

    const acknowledge = useCallback((ids) => setAcknowledged((prev) => new Set([...prev, ...ids])), []);

    const armSound = useCallback(async () => {
        const ok = await enableSound();
        setSoundReady(ok);
        if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
            await Notification.requestPermission().catch(() => {});
        }
        return ok;
    }, []);

    const value = useMemo(
        () => ({ alerts, status: enabled ? status : 'off', soundReady, armSound, acknowledge }),
        [alerts, enabled, status, soundReady, armSound, acknowledge],
    );

    const acknowledgeAll = () => acknowledge(ringing.map((a) => a.id));

    return (
        <SosContext.Provider value={value}>
            {children}

            {enabled && status === 'error' && (
                <div role="alert" className="fixed inset-x-3 bottom-4 z-[60] mx-auto flex w-fit items-center gap-2.5 rounded-xl bg-alarm px-4 py-3 text-sm font-medium text-white shadow-pop">
                    <WifiOff className="size-4 shrink-0" aria-hidden="true" />
                    SOS alerts are not reaching this screen. Retrying…
                </div>
            )}

            {ringing.length > 0 && (
                <SosAlarm
                    alerts={ringing} soundReady={soundReady} onArmSound={armSound} onSilence={acknowledgeAll}
                    onRespond={() => { acknowledgeAll(); navigate(`/safety?alert=${ringing[0].id}`); }}
                />
            )}
        </SosContext.Provider>
    );
}

/** Above everything else, and answered rather than dismissed: Escape does nothing. */
function SosAlarm({ alerts, soundReady, onArmSound, onSilence, onRespond }) {
    const ref = useOverlay();
    // Someone mid-sentence would answer this with their next space or Enter, so
    // for them the keyboard waits on the alarm itself, one Tab from its buttons.
    const [typing] = useState(() => !!document.activeElement?.matches('input, textarea, select'));
    return (
        <div className="fixed inset-0 z-[70] flex items-end justify-center p-3 sm:items-center">
            <div className="scrim" />
            <div
                ref={ref} role="alertdialog" aria-modal="true" aria-labelledby="sos-title" tabIndex={-1}
                className="dialog relative w-full max-w-md overflow-hidden rounded-2xl bg-surface shadow-pop outline-none"
            >
                <div className="flex items-center gap-3 bg-alarm px-5 py-3.5 text-white">
                    <Siren className="size-6 shrink-0 animate-pulse" aria-hidden="true" />
                    <h2 id="sos-title" className="text-lg font-semibold">{alerts.length === 1 ? 'SOS alert' : `${alerts.length} SOS alerts`}</h2>
                    <span className="ml-auto text-sm">{formatAge(alerts[0].createdAt)}</span>
                </div>

                <ul className="max-h-[45dvh] divide-y divide-line overflow-y-auto px-5">
                    {alerts.map((a) => {
                        const located = !!coordsOf(a);
                        const LocationIcon = located ? MapPin : MapPinOff;
                        return (
                            <li key={a.id} className="flex items-start gap-3.5 py-4">
                                <Avatar name={a.name} size={48} className="bg-danger-soft text-danger" />
                                <div className="min-w-0">
                                    <p className="text-lg font-semibold text-fg">{a.name || 'Unknown'}</p>
                                    <p className="text-sm text-fg-2">{roleLabel(a.role)}{a.rideId ? ', on a ride' : ''}{alerts.length > 1 && `, ${formatAge(a.createdAt)}`}</p>
                                    <p className={`mt-1 flex items-center gap-1.5 text-sm ${located ? 'text-fg-2' : 'text-warn'}`}>
                                        <LocationIcon className="size-4 shrink-0" aria-hidden="true" /> {located ? 'Location shared' : 'No location shared'}
                                    </p>
                                </div>
                            </li>
                        );
                    })}
                </ul>

                <div className="flex flex-col gap-2 p-5 pt-1">
                    <button type="button" autoFocus={!typing} className="btn btn-alarm btn-lg" onClick={onRespond}><ArrowRight /> Open and respond</button>
                    <button type="button" className="btn btn-default btn-lg" onClick={onSilence}><VolumeX /> Silence this alarm</button>
                    {!soundReady && (
                        <button type="button" className="btn btn-ghost btn-lg" onClick={onArmSound}><BellRing /> Sound is blocked. Turn it on</button>
                    )}
                </div>
            </div>
        </div>
    );
}
