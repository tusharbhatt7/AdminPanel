import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ExternalLink, Route } from 'lucide-react';
import { fetchRidesPage, listenToRides, fetchRidesForParty, fetchRideById } from '../services/rideService';
import RideDetailDrawer from '../components/RideDetailDrawer';
import { Banner, DataTable, Empty, LoadError, PageHeader, Plate, RowButton, SearchField, Spinner, Tabs } from '../components/ui';
import { normaliseRide } from '../lib/activeRides';
import {
    RIDE_PRESETS, isRidePreset, statusStyle, statusLabel,
    formatAge, formatDateTime, formatCurrency, isStaleActive, STALE_ACTIVE_HOURS,
} from '../lib/rideStatus';

const EMPTY_FEED = { status: 'loading', rides: [], lastDoc: null, hasMore: false, atLimit: false, error: null, forView: null };

const PRESET_TABS = Object.entries(RIDE_PRESETS).map(([key, preset]) => ({ key, label: preset.label }));

const isStalled = (ride) => isStaleActive(ride) && !['completed', 'cancelled'].includes(ride.status);

const Status = ({ ride }) => (
    <span className="inline-flex flex-wrap items-center gap-1.5">
        <span className={statusStyle(ride.status)}>{statusLabel(ride.status)}</span>
        {isStalled(ride) && <span className="pill pill-tag pill-warn">Stalled</span>}
    </span>
);

const Places = ({ ride }) => (
    <div className="max-w-md min-w-0">
        <RowButton>{ride.pickup.address ?? 'Pickup not recorded'}</RowButton>
        <p className="truncate text-xs text-fg-2">to {ride.destination.address ?? 'a place that was not recorded'}</p>
    </div>
);

const COLUMNS = [
    { key: 'route', header: 'Route', cell: (r) => <Places ride={r} /> },
    { key: 'status', header: 'Status', cell: (r) => <Status ride={r} /> },
    { key: 'fare', header: 'Fare', num: true, cell: (r) => formatCurrency(r.fare) },
    {
        key: 'driver', header: 'Driver',
        cell: (r) => (
            <div className="flex flex-col items-start gap-0.5">
                <span>{r.driverName ?? <span className="text-fg-3">Unassigned</span>}</span>
                <Plate value={r.raw.vehicleNumber} />
            </div>
        ),
    },
    {
        key: 'requested', header: 'Requested', className: 'whitespace-nowrap',
        cell: (r) => <><p>{formatAge(r.requestTime)}</p><p className="text-xs text-fg-3">{formatDateTime(r.requestTime)}</p></>,
    },
];

export default function RideManagement() {
    const [searchParams, setSearchParams] = useSearchParams();
    const requested = searchParams.get('status');
    const presetKey = isRidePreset(requested) ? requested : 'all';
    const preset = RIDE_PRESETS[presetKey];

    // `driver` and `user` scope the list to one person's history.
    const partyField = searchParams.get('driver') ? 'assignedDriverId' : searchParams.get('user') ? 'userId' : null;
    const partyValue = searchParams.get('driver') ?? searchParams.get('user');
    const isCustomer = partyField === 'userId';
    const view = partyField ? `${partyField}:${partyValue}` : presetKey;

    const [feed, setFeed] = useState(EMPTY_FEED);
    const [loadingMore, setLoadingMore] = useState(false);
    const loading = feed.forView !== view || feed.status === 'loading';

    // The box is typed into here and mirrored into ?q=, so a filtered view can
    // be shared. A search sent from the top bar while this page is open arrives
    // as a new navigation, and has to reach the box too.
    const [search, setSearch] = useState(() => searchParams.get('q') ?? '');
    const location = useLocation();
    const arrivedBy = useNavigationType();
    const [seen, setSeen] = useState(location.key);
    if (location.key !== seen) {
        setSeen(location.key);
        if (arrivedBy !== 'REPLACE') setSearch(searchParams.get('q') ?? '');
    }

    const setParam = useCallback((name, value) => setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(name, value); else next.delete(name);
        return next;
    }, { replace: true }), [setSearchParams]);

    useEffect(() => {
        let cancelled = false;
        const succeed = (result) => { if (!cancelled) setFeed({ ...EMPTY_FEED, status: 'ok', ...result, forView: view }); };
        const fail = (error) => {
            console.error('Rides failed:', error);
            if (!cancelled) setFeed({ ...EMPTY_FEED, status: 'error', error, forView: view });
        };
        const stop = () => { cancelled = true; };

        // One person's history replaces the preset feed. Paging it through the
        // same path would mean filtering a global page down to one person.
        if (partyField) {
            fetchRidesForParty({ field: partyField, value: partyValue }).then((rides) => succeed({ rides }), fail);
            return stop;
        }

        // Presets an admin watches stream; presets they browse are paged.
        if (preset.live) {
            const unsubscribe = listenToRides(preset.statuses, succeed, fail);
            return () => { stop(); unsubscribe(); };
        }

        fetchRidesPage({ statuses: preset.statuses }).then(succeed, fail);
        return stop;
    }, [view, partyField, partyValue, preset]);

    // A linked ride may be too old to be in the loaded page, so it is then
    // fetched on its own.
    const openId = searchParams.get('ride');
    const listed = feed.rides.find((r) => r.id === openId) ?? null;
    const [fetched, setFetched] = useState(null);
    const needsFetch = !!openId && !loading && !listed;

    useEffect(() => {
        if (!needsFetch) return undefined;
        let cancelled = false;
        fetchRideById(openId)
            .catch((error) => { console.error('Ride lookup failed:', error); return null; })
            .then((ride) => { if (!cancelled) setFetched({ id: openId, ride }); });
        return () => { cancelled = true; };
    }, [needsFetch, openId]);

    const answer = fetched?.id === openId ? fetched : null;
    const openRide = listed ?? answer?.ride ?? null;

    const loadMore = async () => {
        setLoadingMore(true);
        try {
            const next = await fetchRidesPage({ statuses: preset.statuses, lastDoc: feed.lastDoc });
            setFeed((prev) => (prev.forView === view
                ? { ...prev, rides: [...prev.rides, ...next.rides], lastDoc: next.lastDoc, hasMore: next.hasMore }
                : prev));
        } catch (error) {
            console.error('Loading more rides failed:', error);
            toast.error('More rides could not be loaded. Try again.');
        } finally {
            setLoadingMore(false);
        }
    };

    const rides = useMemo(() => feed.rides.map(normaliseRide), [feed.rides]);

    const rows = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return rides;
        return rides.filter((r) => [
            r.id, r.shortId, r.pickup.address, r.raw.pickupName, r.destination.address, r.raw.destName,
            r.driverName, r.vehicleNumber, r.customerId, r.customerName, r.customerEmail, r.status,
        ].some((f) => f && String(f).toLowerCase().includes(q)));
    }, [rides, search]);

    const stalled = presetKey === 'active' && !loading ? rides.filter(isStalled).length : 0;
    const partyName = partyField && (isCustomer ? rides[0]?.customerName ?? rides[0]?.customerEmail : rides[0]?.driverName);

    // A brand new composite index takes a few minutes to build; Firestore's
    // message carries the link that shows how far along it is.
    const indexUrl = feed.error?.message?.match(/https:\/\/console\.firebase\.google\.com\S+/)?.[0];

    return (
        <div className="flex flex-col gap-5">
            <PageHeader
                title={partyField ? 'Ride history' : 'All rides'} live={!!preset.live && !partyField && !loading && feed.status === 'ok'}
                actions={presetKey !== 'all' && <Link to="/dashboard" className="btn btn-ghost">Back to dashboard</Link>}
            >
                {partyField ? `The most recent rides for one ${isCustomer ? 'customer' : 'driver'}, newest first.` : preset.blurb}
            </PageHeader>

            {partyField ? (
                <Banner
                    tone="info"
                    action={(
                        <>
                            <Link to={isCustomer ? `/customers?customer=${partyValue}` : `/drivers?driver=${partyValue}`} className="btn btn-default btn-sm">Open profile</Link>
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSearchParams({}, { replace: true })}>Show all rides</button>
                        </>
                    )}
                >
                    Showing rides for {isCustomer ? 'customer' : 'driver'}{' '}
                    {partyName ? <strong>{partyName}</strong> : <span className="font-mono text-xs text-fg">{partyValue}</span>}.
                </Banner>
            ) : (
                <Tabs
                    label="Ride status" tabs={PRESET_TABS} value={presetKey}
                    onChange={(key) => setSearchParams((prev) => {
                        const next = new URLSearchParams();
                        if (key !== 'all') next.set('status', key);
                        if (prev.get('q')) next.set('q', prev.get('q'));
                        return next;
                    }, { replace: true })}
                />
            )}

            {stalled > 0 && (
                <Banner tone="warn">
                    <strong>{stalled} {stalled === 1 ? 'ride has' : 'rides have'} been open for more than {STALE_ACTIVE_HOURS} hours.</strong>{' '}
                    Neither app closes a ride by itself, so {stalled === 1 ? 'this is' : 'these are'} most likely abandoned.
                </Banner>
            )}
            {answer && !openRide && (
                <Banner tone="warn" action={<button type="button" className="btn btn-default btn-sm" onClick={() => setParam('ride', null)}>Dismiss</button>}>
                    There is no ride with the ID <span className="font-mono text-xs text-fg">{openId}</span>.
                </Banner>
            )}

            {feed.status === 'error' && !loading ? (
                <div className="flex flex-col items-start gap-3">
                    <LoadError error={feed.error} what="Rides" />
                    {indexUrl && (
                        <a href={indexUrl} target="_blank" rel="noreferrer" className="btn btn-default">
                            Check index status <ExternalLink />
                        </a>
                    )}
                </div>
            ) : (
                <section className="card overflow-hidden">
                    <div className="flex flex-wrap items-center gap-2.5 border-b border-line p-3 sm:px-4">
                        <SearchField
                            value={search} placeholder="Search route, driver, vehicle or ride ID" className="w-full md:max-w-sm"
                            onChange={(value) => { setSearch(value); setParam('q', value.trim()); }}
                        />
                        {!loading && (
                            <p className="ml-auto text-sm text-fg-2 tabular-nums max-md:w-full">
                                {search.trim() && <><span className="font-semibold text-fg">{rows.length}</span> of </>}
                                <span className="font-semibold text-fg">{rides.length}</span> loaded
                            </p>
                        )}
                    </div>

                    <DataTable
                        label="Rides" columns={COLUMNS} rows={rows} loading={loading} minWidth="44rem"
                        onRowClick={(ride) => setParam('ride', ride.id)}
                        empty={(
                            <Empty icon={Route} title="No rides here">
                                {search.trim()
                                    ? `None of the ${rides.length} loaded rides match.${feed.hasMore ? ' Load more to look further back.' : ''}`
                                    : 'Nothing matches this view yet.'}
                            </Empty>
                        )}
                        card={(ride) => (
                            <div className="flex flex-col gap-2">
                                <div className="flex items-center justify-between gap-2">
                                    <Status ride={ride} />
                                    <span className="font-semibold text-fg">{formatCurrency(ride.fare)}</span>
                                </div>
                                <Places ride={ride} />
                                <p className="text-xs text-fg-3">{ride.driverName ?? 'Unassigned'}, {formatAge(ride.requestTime)}</p>
                            </div>
                        )}
                        footer={!loading && (rows.length > 0 || feed.hasMore) && (
                            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm text-fg-2">
                                <p>
                                    {feed.atLimit ? 'Showing the 200 most recent rides. ' : 'Newest first. '}
                                    {rows.length > 0 && `The oldest here is from ${formatDateTime(rows.at(-1).requestTime)}.`}
                                </p>
                                {feed.hasMore && (
                                    <button type="button" onClick={loadMore} disabled={loadingMore} className="btn btn-default btn-sm">
                                        {loadingMore && <Spinner />}{loadingMore ? 'Loading…' : 'Load more'}
                                    </button>
                                )}
                            </div>
                        )}
                    />
                </section>
            )}

            {openRide && <RideDetailDrawer key={openRide.id} ride={normaliseRide(openRide)} onClose={() => setParam('ride', null)} />}
        </div>
    );
}
