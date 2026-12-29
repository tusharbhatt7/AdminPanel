import React from 'react';
import { ExternalLink } from 'lucide-react';
import RecentList from './RecentList';
import { RouteLine } from './RideBits';
import { formatAge, formatCurrency, statusLabel, statusStyle } from '../lib/rideStatus';
import { normaliseRide } from '../lib/activeRides';

const routeLink = ({ pickup, destination }) =>
    pickup.lat !== null && destination.lat !== null
        ? `https://www.google.com/maps/dir/?api=1&origin=${pickup.lat},${pickup.lng}&destination=${destination.lat},${destination.lng}`
        : null;

/**
 * The dashboard's at-a-glance list of rides in flight. The full map lives on
 * Active rides; this stays a list because it shares a row with other cards and
 * a map that size shows less than six legible lines do.
 */
export default function LiveRidesPanel({ rides, loading = false }) {
    return (
        <RecentList
            title="Live rides" viewAllTo="/rides?status=active" loading={loading} rows={rides}
            skeletonRows={6} empty="No rides on the road right now."
            item={(raw) => {
                const ride = normaliseRide(raw);
                const link = routeLink(ride);
                return {
                    to: `/live?ride=${ride.id}`,
                    title: <RouteLine ride={ride} />,
                    detail: `${ride.driverName ?? 'No driver assigned'}, ${formatAge(ride.requestTime)}`,
                    value: formatCurrency(ride.fare),
                    status: <span className={statusStyle(ride.status)}>{statusLabel(ride.status)}</span>,
                    action: link && (
                        <a href={link} target="_blank" rel="noreferrer" aria-label="Open route in Google Maps" title="Open route in Google Maps" className="btn btn-ghost btn-icon btn-sm">
                            <ExternalLink />
                        </a>
                    ),
                };
            }}
        />
    );
}
