import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Maximize2, Minimize2, RefreshCw } from 'lucide-react';
import { useAuth } from '../lib/useAuth';
import { PERMISSIONS } from '../lib/roles';
import ActiveRideList from '../components/ActiveRideList';
import ActiveRideDetail from '../components/ActiveRideDetail';
import { Banner, LoadError, PageHeader, Stat, StatGrid, Switch } from '../components/ui';
import {
    listenActiveRides, listenAllDriverPositions, listenPassengerPosition,
    fetchDriverLastLocation,
} from '../services/liveTrackingService';
import { normaliseRide, deriveIssues, AWAITING_STATUSES, IN_PROGRESS_STATUSES } from '../lib/activeRides';
import { toDate } from '../lib/rideStatus';

/**
 * Active Rides — the dispatch console.
 *
 * Two sources joined on assignedDriverId: Firestore knows which rides are in
 * flight, RTDB knows where each driver is. Driver positions arrive as one
 * listener on the whole active_drivers node rather than one per ride; twenty
 * rides would otherwise be twenty sockets for a payload that comes down in a
 * single message.
 */

// A trail point closer than this to the last one is noise, not movement.
const TRAIL_MIN_METRES = 5;
const TRAIL_MAX_POINTS = 300;

const metresBetween = (a, b) => {
    const R = 6_371_000;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(b.latitude - a.lat);
    const dLng = toRad(b.longitude - a.lng);
    const h = Math.sin(dLat / 2) ** 2
        + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
};

export default function ActiveRides() {
    const { actor, can } = useAuth();
    const canCancel = can(PERMISSIONS.RIDES_READ) && can(PERMISSIONS.DRIVERS_WRITE);

    const [params, setParams] = useSearchParams();
    const selectedId = params.get('ride');

    const [rides, setRides] = useState(null);
    const [positions, setPositions] = useState({});
    const [lastKnown, setLastKnown] = useState({});
    const [passenger, setPassenger] = useState(null);
    const [trails, setTrails] = useState({});
    const [includeSearching, setIncludeSearching] = useState(true);
    const [ridesError, setRidesError] = useState(null);
    const [positionsError, setPositionsError] = useState(null);
    const [fullscreen, setFullscreen] = useState(false);

    // Bumping this re-creates both listeners, which forces a fresh server read.
    // The feed is already live, so Refresh is for the moment an operator stops
    // trusting the screen — it has to actually re-fetch, not just re-render.
    const [generation, setGeneration] = useState(0);
    const [lastSync, setLastSync] = useState(null);

    // A ticking clock, passed into every freshness label so they all agree and
    // none of them freeze between snapshots.
    const [now, setNow] = useState(0);
    useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), 5000);
        return () => clearInterval(id);
    }, []);

    useEffect(() => listenActiveRides(
        (list) => { setRides(list); setRidesError(null); setLastSync(Date.now()); },
        (error) => { setRides([]); setRidesError(error ?? {}); },
        { includeSearching },
    ), [includeSearching, generation]);

    useEffect(
        () => listenAllDriverPositions(
            (next) => { setPositions(next); setPositionsError(null); },
            (error) => setPositionsError(error ?? {}),
        ),
        [generation],
    );

    const normalised = useMemo(() => (rides ?? []).map(normaliseRide), [rides]);

    const assignedDriverIds = useMemo(
        () => [...new Set(normalised.map((r) => r.driverId).filter(Boolean))],
        [normalised],
    );

    // A driver on a live ride who is absent from active_drivers has lost
    // connection. Their last-known position still helps, so it is read once and
    // always flagged stale.
    const fetchedRef = useRef(new Set());
    useEffect(() => {
        const live = new Set(assignedDriverIds);
        fetchedRef.current.forEach((id) => { if (!live.has(id)) fetchedRef.current.delete(id); });

        const missing = assignedDriverIds.filter((id) => !positions[id] && !fetchedRef.current.has(id));
        if (!missing.length) return undefined;

        missing.forEach((id) => fetchedRef.current.add(id));
        let cancelled = false;
        (async () => {
            const found = await Promise.all(missing.map(async (id) => [id, await fetchDriverLastLocation(id)]));
            if (!cancelled) setLastKnown((prev) => ({ ...prev, ...Object.fromEntries(found.filter(([, p]) => p)) }));
        })();
        return () => { cancelled = true; };
    }, [assignedDriverIds, positions]);

    // Breadcrumbs: where each driver has actually been while this tab has been
    // open. Nothing stores a position history, so this is session-scoped and
    // starts empty on reload — it is shown as the travelled path, never as the
    // whole journey.
    //
    // Kept in a ref and mirrored into state so appending a point does not
    // depend on the previous render having committed; RTDB can deliver several
    // fixes between paints.
    const trailRef = useRef({});
    useEffect(() => {
        let changed = false;

        for (const [driverId, position] of Object.entries(positions)) {
            if (position.stale || !Number.isFinite(position.latitude)) continue;
            const points = trailRef.current[driverId] ?? [];
            const last = points[points.length - 1];
            // Below five metres is receiver noise, and plotting it draws a
            // scribble over a parked car.
            if (last && metresBetween(last, position) < TRAIL_MIN_METRES) continue;

            trailRef.current[driverId] = [
                ...points.slice(-(TRAIL_MAX_POINTS - 1)),
                { lat: position.latitude, lng: position.longitude },
            ];
            changed = true;
        }

        // Drop drivers who are no longer on a tracked ride, so a long shift
        // does not accumulate paths for cars that finished hours ago.
        const live = new Set(assignedDriverIds);
        for (const id of Object.keys(trailRef.current)) {
            if (!live.has(id)) { delete trailRef.current[id]; changed = true; }
        }

        if (changed) setTrails({ ...trailRef.current });
    }, [positions, assignedDriverIds]);

    const visibleLastKnown = useMemo(() => {
        const live = new Set(assignedDriverIds);
        return Object.fromEntries(Object.entries(lastKnown).filter(([id]) => live.has(id)));
    }, [lastKnown, assignedDriverIds]);

    const positionFor = useCallback(
        (driverId) => (driverId ? positions[driverId] ?? visibleLastKnown[driverId] ?? null : null),
        [positions, visibleLastKnown],
    );

    // One pass that pairs each ride with its position and its derived problems,
    // so the list, the counters and the detail panel never disagree about
    // whether a ride is in trouble.
    const entries = useMemo(() => normalised.map((ride) => {
        const position = positionFor(ride.driverId);
        return {
            ride,
            position,
            issues: deriveIssues(ride, position, now),
            requestedMs: toDate(ride.requestTime)?.getTime() ?? 0,
        };
    }), [normalised, positionFor, now]);

    const selected = entries.find((e) => e.ride.id === selectedId) ?? null;

    // The passenger stream is attached only for the ride being looked at — one
    // document, and only while its panel is open.
    useEffect(() => {
        if (!selectedId) return undefined;
        return listenPassengerPosition(selectedId, (position) => setPassenger({ rideId: selectedId, position }));
    }, [selectedId]);

    const select = (id) => setParams((prev) => {
        const next = new URLSearchParams(prev);
        if (id) next.set('ride', id); else next.delete('ride');
        return next;
    }, { replace: true });

    // A ride that ends while open should not strand the panel on a stale
    // document, but clearing the selection outright would yank the screen away
    // mid-read. The detail panel keeps rendering what it has; only the list
    // stops offering it.
    const stats = useMemo(() => ({
        total: entries.length,
        awaiting: entries.filter((e) => AWAITING_STATUSES.includes(e.ride.status)).length,
        progress: entries.filter((e) => IN_PROGRESS_STATUSES.includes(e.ride.status)).length,
        attention: entries.filter((e) => e.issues.length > 0).length,
    }), [entries]);

    const attentionHint = useMemo(() => {
        const labels = entries.flatMap((e) => e.issues.map((i) => i.label));
        if (!labels.length) return 'Every ride is healthy';
        const tally = labels.reduce((acc, l) => ({ ...acc, [l]: (acc[l] ?? 0) + 1 }), {});
        return Object.entries(tally).map(([l, n]) => `${n} ${l.toLowerCase()}`).join(', ');
    }, [entries]);

    const loading = rides === null;

    return (
        <div className={`flex flex-col gap-6 ${fullscreen ? 'canvas fixed inset-0 z-40 overflow-x-hidden overflow-y-auto p-4 sm:p-6' : ''}`}>
            <PageHeader
                title="Active rides" live={!loading && !ridesError}
                actions={(
                    <>
                        {lastSync && (
                            <span className="text-sm text-fg-3">
                                Synced {new Date(lastSync).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                        )}
                        <Switch checked={includeSearching} onChange={setIncludeSearching} className="mx-1.5">Include searching</Switch>
                        <button type="button" onClick={() => setGeneration((g) => g + 1)} className="btn btn-default"><RefreshCw /> Refresh</button>
                        <button
                            type="button" onClick={() => setFullscreen((v) => !v)} className="btn btn-default btn-icon"
                            aria-label={fullscreen ? 'Exit full screen' : 'Full screen'} title={fullscreen ? 'Exit full screen' : 'Full screen'}
                        >
                            {fullscreen ? <Minimize2 /> : <Maximize2 />}
                        </button>
                    </>
                )}
            >
                Monitor every ride in flight and handle problems as they appear.
            </PageHeader>

            <StatGrid>
                <Stat label="Active rides" value={stats.total} loading={loading} note={includeSearching ? 'Including rides still searching' : 'Driver assigned'} />
                <Stat label="Awaiting pickup" value={stats.awaiting} loading={loading} note="Driver on the way" />
                <Stat label="In progress" value={stats.progress} loading={loading} note="Passenger or parcel aboard" />
                <Stat label="Needs attention" value={stats.attention} loading={loading} note={attentionHint} noteTone={stats.attention ? 'warn' : 'ok'} />
            </StatGrid>

            {ridesError && <LoadError error={ridesError} what="Active rides" />}
            {positionsError && (
                <Banner tone="warn" title="Driver positions are unavailable, so every ride will read as “No signal”.">
                    Check that <span className="font-mono text-xs text-fg">VITE_FIREBASE_DATABASE_URL</span> is set and that the Realtime
                    Database rules let an admin read <span className="font-mono text-xs text-fg">active_drivers</span>.
                </Banner>
            )}
            {selectedId && !selected && !loading && !ridesError && (
                <Banner
                    tone="info"
                    action={(
                        <>
                            <Link to={`/rides?ride=${selectedId}`} className="btn btn-default btn-sm">Open its record</Link>
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => select(null)}>Dismiss</button>
                        </>
                    )}
                >
                    That ride is no longer in flight.
                </Banner>
            )}

            {/* Side by side when there is room. Otherwise the ride replaces the
                queue, with a way back, so it is not somewhere below it. */}
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,30rem)_minmax(0,1fr)]">
                <ActiveRideList
                    entries={entries}
                    loading={loading}
                    selectedId={selectedId}
                    onSelect={(id) => select(id === selectedId ? null : id)}
                    className={selected ? 'max-xl:hidden' : ''}
                />
                <ActiveRideDetail
                    ride={selected?.ride ?? null}
                    position={selected?.position ?? null}
                    passenger={passenger?.rideId === selectedId ? passenger : null}
                    trail={selected?.ride.driverId ? trails[selected.ride.driverId] : null}
                    actor={actor}
                    canCancel={canCancel}
                    onClose={() => select(null)}
                />
            </div>
        </div>
    );
}
