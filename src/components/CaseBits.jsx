import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, MapPinOff } from 'lucide-react';
import LiveMap from './LiveMap';
import { coordsOf } from '../lib/contact';
import { plainOrNull } from '../lib/pii';

/** Pieces shared by the safety, complaints, cancel-request and settings screens. */

export const PageHeader = ({ title, children, aside }) => (
    <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
            <h1 className="text-[20px] font-bold tracking-tight text-fg">{title}</h1>
            <p className="mt-0.5 text-[13px] text-fg-2">{children}</p>
        </div>
        {aside}
    </div>
);

export const Tabs = ({ tabs, value, onChange }) => (
    <div className="flex flex-wrap gap-1 p-1 border rounded-lg bg-raised border-line w-fit">
        {tabs.map((t) => (
            <button
                key={t.key} type="button" onClick={() => onChange(t.key)} aria-pressed={value === t.key}
                className={`px-3 py-1 rounded-md text-[12px] font-medium transition-colors ${
                    value === t.key ? 'bg-surface text-fg' : 'text-fg-3 hover:text-fg'
                }`}
            >
                {t.label}{typeof t.count === 'number' && <span className="ml-1.5 tabular text-fg-3">{t.count}</span>}
            </button>
        ))}
    </div>
);

export const LoadError = ({ error, what }) => (
    <p role="alert" className="flex items-start gap-2 p-3 text-[13px] border rounded-lg border-danger/40 bg-danger-soft text-fg-2">
        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-danger" />
        <span>
            <strong className="text-fg">{what} could not be loaded.</strong>{' '}
            {error?.code === 'permission-denied' && 'The Firestore rules refused this read.'}
            {error?.code === 'failed-precondition' && 'A Firestore index is missing or still building.'}
            {!['permission-denied', 'failed-precondition'].includes(error?.code) && (error?.message || 'Check the connection and reload.')}
        </span>
    </p>
);

export const Empty = ({ icon, children }) => {
    const Icon = icon;
    return (
        <div className="py-12 text-center border rounded-xl bg-surface border-line">
            <Icon className="w-6 h-6 mx-auto mb-2 opacity-50 text-fg-3" />
            <p className="text-[13px] text-fg-3">{children}</p>
        </div>
    );
};

export const Loading = ({ rows = 3 }) => (
    <div className="flex flex-col gap-2">
        {Array.from({ length: rows }).map((_, i) => <div key={i} className="h-20 skeleton rounded-xl" />)}
    </div>
);

export const Detail = ({ label, value, mono }) => (value === null || value === undefined || value === '' ? null : (
    <div className="min-w-0">
        <p className="eyebrow">{label}</p>
        <p className={`text-[13px] text-fg break-words ${mono ? 'font-mono' : ''}`}>{value}</p>
    </div>
));

/** The ride a report was raised on, from the fields the app copied across. */
export const RideFacts = ({ record }) => {
    if (!record.rideId) return <p className="text-[13px] text-fg-3">Not raised during a ride.</p>;
    return (
        <div className="grid gap-3 sm:grid-cols-2">
            <div>
                <p className="eyebrow">Ride</p>
                <Link to={`/rides?ride=${record.rideId}`} className="font-mono text-[13px] text-link hover:underline">{record.rideId}</Link>
            </div>
            <Detail label="Vehicle" value={record.vehicleNumber ? plainOrNull(record.vehicleNumber) ?? 'Encrypted' : null} mono />
            <Detail label="Driver" value={plainOrNull(record.driverName)} />
            <Detail label="Rider" value={plainOrNull(record.customerName)} />
            <Detail label="Pickup" value={record.pickupAddress} />
            <Detail label="Destination" value={record.destinationAddress} />
        </div>
    );
};

/** One person or incident on the live map. Keyed by record so each gets a fresh fit. */
export function IncidentMap({ record, fixAt = null, className = 'h-72' }) {
    const coords = coordsOf(record);
    const lat = coords?.lat;
    const lng = coords?.lng;
    const markers = useMemo(
        () => (lat === undefined ? [] : [{
            id: record.id, rideId: record.id, kind: 'incident', lat, lng, fixAt, label: record.name || 'Reported here',
        }]),
        [record.id, record.name, lat, lng, fixAt],
    );

    if (!coords) {
        return (
            <div className={`${className} grid place-items-center rounded-xl border border-line bg-raised`}>
                <p className="flex items-center gap-2 text-[13px] text-fg-2"><MapPinOff className="w-4 h-4" /> No location was shared.</p>
            </div>
        );
    }
    return <LiveMap key={record.id} markers={markers} focusId={record.id} className={`${className} rounded-xl border border-line overflow-hidden`} />;
}
