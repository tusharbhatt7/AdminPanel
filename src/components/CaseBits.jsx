import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, MapPinOff } from 'lucide-react';
import LiveMap from './LiveMap';
import { Fact, Plate } from './ui';
import { coordsOf } from '../lib/contact';
import { plainOrNull } from '../lib/pii';
import { shortRideId } from '../lib/activeRides';

/** Pieces shared by the SOS, accident and complaint screens. */

/**
 * A list beside the case it opens. On a small screen there is room for one of
 * them, so the case replaces the list and offers a way back.
 */
export const CaseColumns = ({ list, showCase, onBack, backLabel, children }) => (
    <div className="grid items-start gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <div className={`flex flex-col gap-2.5 lg:sticky lg:top-0 lg:-m-1 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:p-1 ${showCase ? 'max-lg:hidden' : ''}`}>
            {list}
        </div>
        <div className={`min-w-0 ${showCase ? '' : 'max-lg:hidden'}`}>
            <button type="button" onClick={onBack} className="btn btn-ghost btn-sm -ml-2 mb-3 lg:hidden"><ArrowLeft /> {backLabel}</button>
            {children}
        </div>
    </div>
);

/** One entry in that list. */
export const CaseItem = ({ selected, alarm = false, onSelect, children }) => (
    <button
        type="button" aria-pressed={selected} onClick={onSelect}
        className={`card block w-full p-3.5 text-left transition-colors duration-150 ${
            selected ? (alarm ? 'lg:border-danger lg:ring-1 lg:ring-danger' : 'lg:border-fg lg:ring-1 lg:ring-fg') : 'hover:border-line-strong'
        }`}
    >
        {children}
    </button>
);

/** The ride a report was raised on, from the fields the app copied across. `children` adds more facts. */
export const RideFacts = ({ record, children }) => (
    <div>
        {!record.rideId && <p className="text-sm text-fg-2">Not raised during a ride.</p>}
        <dl className={`grid grid-cols-2 gap-x-4 gap-y-3.5 sm:grid-cols-3 ${record.rideId ? '' : 'mt-3 empty:hidden'}`}>
            {record.rideId && (
                <>
                    <Fact label="Ride">
                        <Link to={`/rides?ride=${record.rideId}`} title={record.rideId} className="link font-mono text-xs">{shortRideId(record.rideId)}</Link>
                    </Fact>
                    <Fact label="Vehicle" value={record.vehicleNumber && <Plate value={record.vehicleNumber} />} />
                    <Fact label="Driver" value={plainOrNull(record.driverName)} />
                    <Fact label="Rider" value={plainOrNull(record.customerName)} />
                    <Fact label="Pickup" value={record.pickupAddress} />
                    <Fact label="Destination" value={record.destinationAddress} />
                </>
            )}
            {children}
        </dl>
    </div>
);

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
            <p className="flex h-20 items-center justify-center gap-2 bg-raised text-sm text-fg-2">
                <MapPinOff className="size-4" aria-hidden="true" /> No location was shared.
            </p>
        );
    }
    return <LiveMap key={record.id} markers={markers} focusId={record.id} className={`w-full ${className}`} />;
}
