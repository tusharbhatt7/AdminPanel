import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Siren, VolumeX, BellRing, WifiOff } from 'lucide-react';
import { SosContext } from './sosContextObject';
import { useAuth } from '../lib/useAuth';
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

    const first = ringing[0];

    return (
        <SosContext.Provider value={value}>
            {children}

            {enabled && status === 'error' && (
                <div role="alert" className="fixed z-[60] bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 px-4 py-2.5 text-[13px] rounded-lg border bg-surface border-danger text-fg lift">
                    <WifiOff className="w-4 h-4 text-danger" />
                    SOS alerts are not reaching this screen. Retrying…
                </div>
            )}

            {first && (
                <div role="alertdialog" aria-modal="true" aria-label="SOS emergency" className="fixed inset-0 z-[70] grid p-4 place-items-center bg-danger/40 backdrop-blur-sm">
                    <div className="w-full max-w-lg p-6 border-2 rounded-xl bg-surface border-danger lift">
                        <div className="flex items-center gap-3">
                            <span className="grid w-12 h-12 rounded-full place-items-center bg-danger-soft text-danger animate-pulse"><Siren className="w-6 h-6" /></span>
                            <div>
                                <h2 className="text-[20px] font-bold text-danger">SOS emergency</h2>
                                <p className="text-[13px] text-fg-2">
                                    {ringing.length === 1 ? 'Someone needs help now.' : `${ringing.length} people need help now.`}
                                </p>
                            </div>
                        </div>
                        <ul className="mt-4 overflow-y-auto divide-y max-h-60 divide-line">
                            {ringing.map((a) => (
                                <li key={a.id} className="py-2">
                                    <p className="text-[15px] font-semibold text-fg">{a.name || 'Unknown'} <span className="font-normal text-fg-2">· {roleLabel(a.role)}</span></p>
                                    <p className="text-[12px] text-fg-3">{formatAge(a.createdAt)}{a.rideId ? ' · on a ride' : ''}</p>
                                </li>
                            ))}
                        </ul>
                        <div className="flex flex-wrap gap-2 mt-5">
                            <button
                                type="button" autoFocus className="btn btn-primary"
                                onClick={() => { acknowledge(ringing.map((a) => a.id)); navigate(`/safety?alert=${first.id}`); }}
                            >
                                Open and respond
                            </button>
                            <button type="button" className="btn btn-default" onClick={() => acknowledge(ringing.map((a) => a.id))}>
                                <VolumeX className="w-4 h-4" /> Silence
                            </button>
                            {!soundReady && (
                                <button type="button" className="btn btn-danger" onClick={armSound}>
                                    <BellRing className="w-4 h-4" /> Sound is blocked. Turn on
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </SosContext.Provider>
    );
}
