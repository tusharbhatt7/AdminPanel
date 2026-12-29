import React, { useMemo, useState } from 'react';
import { MapPinOff } from 'lucide-react';
import { statusLabel, statusTone, formatCurrency, toDate } from '../lib/rideStatus';
import { AWAITING_STATUSES, IN_PROGRESS_STATUSES, worstTone } from '../lib/activeRides';
import { toneText } from '../lib/tones';
import { vehicleLabel } from '../lib/vehicles';
import { Empty, Plate, SearchField, Tabs } from './ui';

const SORTS = {
    latest: { label: 'Latest', compare: (a, b) => b.requestedMs - a.requestedMs },
    oldest: { label: 'Longest waiting', compare: (a, b) => a.requestedMs - b.requestedMs },
    fare: { label: 'Highest fare', compare: (a, b) => (b.ride.fare ?? 0) - (a.ride.fare ?? 0) },
};

const TAB_MATCH = {
    all: () => true,
    awaiting: (entry) => AWAITING_STATUSES.includes(entry.ride.status),
    progress: (entry) => IN_PROGRESS_STATUSES.includes(entry.ride.status),
    issues: (entry) => entry.issues.length > 0,
};

const clockTime = (value) =>
    toDate(value)?.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) ?? 'Time not recorded';

/** The queue: every ride in flight, with the ones in trouble saying so. */
export default function ActiveRideList({ entries, loading, selectedId, onSelect, className = '' }) {
    const [tab, setTab] = useState('all');
    const [sort, setSort] = useState('latest');
    const [search, setSearch] = useState('');
    const [vehicle, setVehicle] = useState('all');

    const vehicleTypes = useMemo(
        () => [...new Set(entries.map((e) => e.ride.vehicleType).filter(Boolean))].sort(),
        [entries],
    );

    const count = (key) => entries.filter(TAB_MATCH[key]).length;
    const tabs = [
        { key: 'all', label: 'All', count: count('all') },
        { key: 'awaiting', label: 'Awaiting', count: count('awaiting') },
        { key: 'progress', label: 'In progress', count: count('progress') },
        { key: 'issues', label: 'Issues', count: count('issues'), tone: count('issues') ? 'danger' : undefined },
    ];

    const rows = useMemo(() => {
        const q = search.trim().toLowerCase();
        return entries
            .filter(TAB_MATCH[tab])
            .filter((e) => vehicle === 'all' || e.ride.vehicleType === vehicle)
            .filter((e) => !q || [
                e.ride.id, e.ride.shortId, e.ride.customerName, e.ride.customerEmail, e.ride.customerPhone,
                e.ride.driverName, e.ride.vehicleNumber, e.ride.pickup.address, e.ride.destination.address,
            ].some((f) => f && String(f).toLowerCase().includes(q)))
            .sort(SORTS[sort].compare);
    }, [entries, tab, sort, search, vehicle]);

    return (
        <section className={`card flex flex-col overflow-hidden xl:sticky xl:top-0 xl:max-h-[calc(100dvh-7rem)] ${className}`}>
            <div className="flex flex-col gap-2.5 p-4 pb-1">
                <SearchField value={search} onChange={setSearch} placeholder="Search ride, customer or driver" className="w-full" />
                <div className="flex items-center justify-between gap-2">
                    <select value={vehicle} onChange={(e) => setVehicle(e.target.value)} aria-label="Vehicle type" className="field w-auto">
                        <option value="all">All vehicles</option>
                        {vehicleTypes.map((v) => <option key={v} value={v}>{vehicleLabel(v)}</option>)}
                    </select>
                    <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort rides" className="field w-auto">
                        {Object.entries(SORTS).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
                    </select>
                </div>
            </div>

            <Tabs label="Ride stage" tabs={tabs} value={tab} onChange={setTab} className="shrink-0 px-4" />

            {loading ? (
                <div role="status" aria-label="Loading" className="flex flex-col gap-3 p-4">
                    {Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton h-[4.25rem]" />)}
                </div>
            ) : rows.length === 0 ? (
                <Empty icon={MapPinOff} title={entries.length === 0 ? 'No rides in flight right now' : 'No rides match these filters'} />
            ) : (
                <ul className="divide-y divide-line xl:min-h-0 xl:overflow-y-auto">
                    {rows.map((entry) => (
                        <li key={entry.ride.id}>
                            <RideRow entry={entry} selected={entry.ride.id === selectedId} onSelect={() => onSelect(entry.ride.id)} />
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

function RideRow({ entry, selected, onSelect }) {
    const { ride, issues } = entry;
    const issueTone = worstTone(issues);

    // The pill carries the problem when there is one and the status otherwise:
    // someone scanning the queue needs to see "Location not updating", not
    // "In progress", on the ride that needs them.
    const label = issues[0]?.label ?? statusLabel(ride.status);
    const tone = issueTone ?? statusTone(ride.status);
    const eta = ride.pickupEtaMinutes !== null && AWAITING_STATUSES.includes(ride.status) ? `ETA ${ride.pickupEtaMinutes} min` : null;

    return (
        <button
            type="button" onClick={onSelect} aria-pressed={selected}
            className={`block w-full px-4 py-3 text-left -outline-offset-2 transition-colors duration-150 ${selected ? 'bg-info-soft' : 'hover:bg-hover'}`}
        >
            <span className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold text-fg">{ride.shortId}</span>
                <span className={`pill pill-${tone}`}>{label}</span>
                <span className="ml-auto shrink-0 text-xs text-fg-3">{clockTime(ride.requestTime)}</span>
            </span>
            <span className="mt-2 flex items-end justify-between gap-3">
                <span className="min-w-0">
                    {/* A ride carries an email but no name, so the email is the
                        fallback rather than the word "Customer" on every row. */}
                    <span className="block truncate text-sm font-medium text-fg">{ride.customerName || ride.customerEmail || 'Customer'}</span>
                    <span className="block truncate text-xs text-fg-2">
                        {[ride.driverName ?? 'Unassigned', vehicleLabel(ride.vehicleType)].filter(Boolean).join(', ')}
                    </span>
                </span>
                <span className="flex shrink-0 items-end gap-3">
                    <Plate value={ride.raw.vehicleNumber} />
                    <span className="min-w-[4.5rem] text-right">
                        <span className="block text-sm font-semibold text-fg">{formatCurrency(ride.fare)}</span>
                        <span className={`block text-xs ${issueTone ? toneText(issueTone) : 'text-fg-2'}`}>{issues[0]?.short ?? eta ?? '\u00a0'}</span>
                    </span>
                </span>
            </span>
        </button>
    );
}
