import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
    ArrowLeft, ArrowUpRight, Ban, FileText, MapPin, Navigation, Phone, Route as RouteIcon, Star, Wallet,
} from 'lucide-react';
import LiveMap from './LiveMap';
import { RideTimeline } from './RideBits';
import { Avatar, Banner, CopyId, Dialog, Empty, Fact, Field, Plate, Private, Spinner } from './ui';
import { statusLabel, statusTone, formatCompact, formatCurrency } from '../lib/rideStatus';
import { deriveIssues, worstTone, AWAITING_STATUSES } from '../lib/activeRides';
import { vehicleLabel } from '../lib/vehicles';
import { formatFix } from '../services/liveTrackingService';
import { cancelRideAsAdmin } from '../services/rideService';
import { recordAudit, AUDIT_ACTIONS } from '../services/auditService';
import { toneText } from '../lib/tones';
import { fetchRoute } from '../services/directionsService';
import { fetchCustomerById } from '../services/customerService';
import { plainOrNull } from '../lib/pii';

/**
 * Everything dispatch needs about one ride.
 *
 * Only actions backed by data in this system appear. Reassign Driver, Send
 * Notification, Flag an Issue and the chat view are drawn in the mockups and
 * are absent here on purpose — each needs a Cloud Function or a collection
 * that does not exist, and a button that cannot act is worse than no button.
 */

// The approach route is re-fetched when the driver crosses a grid cell of
// roughly this size, rather than on every position update. Directions is
// billed per request and the car reports every few seconds; snapping the
// request origin to a grid turns a continuous stream into a handful of calls
// per approach, while the live position is still prepended to the drawn path
// so the line stays attached to the car between refreshes.
const APPROACH_GRID_DEGREES = 0.00225; // ~250 m

const snapToGrid = (value) => Math.round(value / APPROACH_GRID_DEGREES) * APPROACH_GRID_DEGREES;

const Panel = ({ title, action = null, children }) => (
    <section className="card p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-fg">{title}</h3>
            {action}
        </div>
        {children}
    </section>
);

const ProfileLink = ({ to }) => (
    <Link to={to} className="link inline-flex items-center gap-1 text-sm">View profile <ArrowUpRight className="size-4" /></Link>
);

const CallLink = ({ phone, missing }) => (phone
    ? <a href={`tel:${phone}`} className="btn btn-default btn-sm"><Phone /> {phone}</a>
    : <span className="inline-flex h-[1.875rem] items-center text-sm text-fg-3">{missing}</span>);

const Stop = ({ label, dot, place }) => (
    <section className="card flex items-center gap-3 p-4">
        <span className={`size-2.5 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
        <div className="min-w-0 flex-1">
            <p className="label">{label}</p>
            <p className="text-sm font-medium text-fg">{place.address ?? 'Not recorded'}</p>
        </div>
        {place.lat !== null && place.lng !== null && (
            <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`} target="_blank" rel="noreferrer"
                aria-label={`Navigate to the ${label.toLowerCase()}`} className="btn btn-default btn-sm"
            >
                <Navigation /> Navigate
            </a>
        )}
    </section>
);

const LegendItem = ({ mark, children }) => (
    <span className="flex items-center gap-1.5"><span className={mark} aria-hidden="true" />{children}</span>
);

export default function ActiveRideDetail({ ride, position, passenger, trail, actor, canCancel = false, onClose }) {
    const [cancelling, setCancelling] = useState(false);
    const [route, setRoute] = useState(null);
    const [customer, setCustomer] = useState(null);
    const [approachRoute, setApproachRoute] = useState(null);

    const customerId = ride?.customerId ?? null;

    // Who booked. A ride carries no name or phone, so this is the only way to
    // show a person rather than an id. Tagged with the customer it was fetched
    // for, so a result still in flight when the selection changes cannot paint
    // the previous rider's name onto this ride.
    useEffect(() => {
        if (!customerId) return undefined;
        let cancelled = false;
        fetchCustomerById(customerId).then((found) => {
            if (!cancelled) setCustomer({ id: customerId, ...(found ?? {}) });
        });
        return () => { cancelled = true; };
    }, [customerId]);

    const pickupLat = ride?.pickup.lat;
    const pickupLng = ride?.pickup.lng;
    const destLat = ride?.destination.lat;
    const destLng = ride?.destination.lng;

    // The road route, fetched once per pair of endpoints and cached in the
    // service. Depending on the coordinates rather than the ride object means
    // a position update every few seconds does not re-request a route that
    // cannot have changed.
    //
    // The result carries the endpoints it was fetched for, and is only drawn
    // when those still match. Clearing it on change would do the same job but
    // one render later — long enough to paint the previous ride's route across
    // the new ride's map, which is exactly the kind of wrong line someone
    // would act on.
    const routeKey = `${pickupLat},${pickupLng}>${destLat},${destLng}`;

    useEffect(() => {
        let cancelled = false;
        if (![pickupLat, pickupLng, destLat, destLng].every(Number.isFinite)) return undefined;

        fetchRoute({ lat: pickupLat, lng: pickupLng }, { lat: destLat, lng: destLng })
            .then((result) => { if (!cancelled) setRoute({ key: routeKey, ...(result ?? {}) }); });

        return () => { cancelled = true; };
    }, [pickupLat, pickupLng, destLat, destLng, routeKey]);

    const activeRoute = route?.key === routeKey ? route : null;

    const showApproachFetch = ride && AWAITING_STATUSES.includes(ride.status)
        && position && Number.isFinite(position.latitude) && Number.isFinite(pickupLat);

    // Road route for the approach leg. The origin is snapped to a grid so this
    // only re-runs once the driver has actually travelled, and fetchRoute
    // caches by rounded endpoints on top of that.
    const anchorLat = showApproachFetch ? snapToGrid(position.latitude) : null;
    const anchorLng = showApproachFetch ? snapToGrid(position.longitude) : null;
    const approachKey = `${anchorLat},${anchorLng}>${pickupLat},${pickupLng}`;

    useEffect(() => {
        let cancelled = false;
        if (![anchorLat, anchorLng, pickupLat, pickupLng].every(Number.isFinite)) return undefined;

        fetchRoute({ lat: anchorLat, lng: anchorLng }, { lat: pickupLat, lng: pickupLng })
            .then((result) => {
                if (!cancelled) setApproachRoute({ key: approachKey, ...(result ?? {}) });
            });

        return () => { cancelled = true; };
    }, [anchorLat, anchorLng, pickupLat, pickupLng, approachKey]);

    // Ride fields win when present (older rides carry them); the user record
    // fills the gap for everything written by the current app.
    const profile = customer?.id === customerId ? customer : null;
    const customerName = ride?.customerName ?? plainOrNull(profile?.name) ?? null;
    const customerPhone = ride?.customerPhone ?? plainOrNull(profile?.phone) ?? null;
    const customerEmail = ride?.customerEmail ?? plainOrNull(profile?.email) ?? null;
    const customerPhoto = profile?.photoUrl ?? null;

    if (!ride) {
        return (
            <div className="card grid min-h-96 place-items-center max-xl:hidden">
                <Empty icon={MapPin} title="Select a ride">Pick one from the queue to see its map, people and timeline.</Empty>
            </div>
        );
    }

    const issues = deriveIssues(ride, position);
    const issueTone = worstTone(issues);

    const markers = [];
    if (position && Number.isFinite(position.latitude)) {
        markers.push({
            id: `driver-${ride.driverId}`, rideId: ride.id, kind: 'driver',
            lat: position.latitude, lng: position.longitude,
            heading: position.heading, stale: position.stale, fixAt: position.timestamp,
            label: `${ride.driverName || 'Driver'}, ${formatFix(position.timestamp)}`,
        });
    }
    if (ride.pickup.lat != null) {
        markers.push({
            id: `pickup-${ride.id}`, rideId: ride.id, kind: 'pickup',
            lat: ride.pickup.lat, lng: ride.pickup.lng, label: ride.pickup.address || 'Pickup',
        });
    }
    if (ride.destination.lat != null) {
        markers.push({
            id: `drop-${ride.id}`, rideId: ride.id, kind: 'drop',
            lat: ride.destination.lat, lng: ride.destination.lng,
            label: ride.destination.address || 'Destination',
        });
    }
    if (passenger?.position) {
        markers.push({
            id: `rider-${ride.id}`, rideId: ride.id, kind: 'passenger',
            lat: passenger.position.latitude, lng: passenger.position.longitude,
            fixAt: passenger.position.timestamp,
            label: `Rider, ${formatFix(passenger.position.timestamp)}`,
        });
    }

    const straightFallback = [pickupLat, pickupLng, destLat, destLng].every(Number.isFinite)
        ? [{ lat: pickupLat, lng: pickupLng }, { lat: destLat, lng: destLng }]
        : null;

    // Driver to pickup, drawn only while they are still on their way there.
    // Once the ride is under way the driver has passed the pickup, and a line
    // running back to it is a connection to somewhere nobody is going.
    const showApproach = AWAITING_STATUSES.includes(ride.status)
        && position && Number.isFinite(position.latitude) && Number.isFinite(pickupLat);

    const approachPath = approachRoute?.key === approachKey ? approachRoute.path : null;

    const approach = !showApproach
        ? null
        : approachPath
            // The fetched route starts at the snapped grid origin, which the
            // car has already driven past. Prepending the live position keeps
            // the line joined to the arrow instead of starting a block away.
            ? [{ lat: position.latitude, lng: position.longitude }, ...approachPath]
            // No road route available: the two points joined, as before.
            : [
                { lat: position.latitude, lng: position.longitude },
                { lat: pickupLat, lng: pickupLng },
            ];
    const startedAt = ride.startedAt ?? ride.acceptedAt ?? ride.requestTime;

    const distance = ride.distanceKm !== null ? `${ride.distanceKm.toFixed(1)} km` : activeRoute?.distanceText ?? null;
    const duration = ride.durationMin !== null ? `${Math.round(ride.durationMin)} min` : activeRoute?.durationText ?? null;
    const open = !['cancelled', 'completed'].includes(ride.status);

    return (
        <div className="flex min-w-0 flex-col gap-4">
            <button type="button" onClick={onClose} className="btn btn-ghost btn-sm -ml-2 self-start xl:hidden"><ArrowLeft /> All active rides</button>

            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h2 className="font-mono text-lg font-semibold text-fg">{ride.shortId}</h2>
                    <CopyId id={ride.id} show="" label="Copy the full ride ID" />
                    <span className={`pill pill-${issueTone ?? statusTone(ride.status)}`}>{issues[0]?.label ?? statusLabel(ride.status)}</span>
                </div>
                <p className="text-sm text-fg-3">
                    Started {formatCompact(startedAt)}{position && `, last location ${formatFix(position.timestamp)}`}
                </p>
            </div>

            {/* The reason dispatch opened this ride. */}
            {issues.map((issue) => (
                <Banner
                    key={issue.key} tone={issue.tone} title={issue.label}
                    action={(
                        <>
                            {issue.key.startsWith('credit_') && ride.driverId && (
                                <Link to="/wallets?tab=review" className="btn btn-default btn-sm"><Wallet /> Review</Link>
                            )}
                            {(issue.key === 'location_stale' || issue.key === 'no_signal') && ride.driverPhone && (
                                <a href={`tel:${ride.driverPhone}`} className="btn btn-default btn-sm"><Phone /> Reach driver</a>
                            )}
                        </>
                    )}
                >
                    {issue.detail}
                </Banner>
            ))}

            <section className="card overflow-hidden">
                {/* No focusId: focus pans to the driver and zooms in, which cut
                    the route in half. This map should show the whole journey. */}
                <LiveMap
                    markers={markers}
                    // A road route when Directions returns one; otherwise the
                    // two endpoints joined, drawn dashed so it cannot be
                    // mistaken for the way the car will actually go.
                    route={activeRoute?.path ?? straightFallback}
                    routeIsRoad={!!activeRoute?.path}
                    approach={approach}
                    trail={trail}
                    className="h-72 w-full"
                />
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-4 py-2.5 text-xs text-fg-2">
                    <LegendItem mark="size-2 rounded-full bg-ok">Pickup</LegendItem>
                    <LegendItem mark="size-2 rounded-full bg-danger">Destination</LegendItem>
                    {ride.driverId && <LegendItem mark="size-2 rounded-full bg-brand">Driver</LegendItem>}
                    {passenger?.position && <LegendItem mark="size-2 rounded-full bg-violet">Rider</LegendItem>}
                    <LegendItem mark={`h-[3px] w-4 rounded ${activeRoute?.path ? 'bg-info' : 'bg-fg-3'}`}>{activeRoute?.path ? 'Route' : 'Direct line'}</LegendItem>
                    {approach && <LegendItem mark="h-[3px] w-4 rounded bg-brand">To pickup</LegendItem>}
                    {trail?.length > 1 && <LegendItem mark="h-[3px] w-4 rounded bg-fg/70">Travelled</LegendItem>}
                    {activeRoute?.distanceText && (
                        <span className="ml-auto text-fg tabular-nums">{activeRoute.distanceText}, {activeRoute.durationText}</span>
                    )}
                </div>
            </section>

            <div className="grid gap-4 md:grid-cols-2">
                <Panel title="Customer" action={ride.customerId && <ProfileLink to={`/customers?customer=${ride.customerId}`} />}>
                    <div className="flex items-start gap-3">
                        <Avatar name={customerName} src={customerPhoto} size={44} />
                        <div className="min-w-0 flex-1">
                            {/* A ride carries an email but no name, so the email
                                stands in until the customer record arrives. */}
                            <p className="truncate font-semibold text-fg">{customerName || customerEmail || 'Unnamed'}</p>
                            {customerName && customerEmail && <p className="truncate text-xs text-fg-2">{customerEmail}</p>}
                            <CopyId id={ride.customerId} show={ride.customerId && `CUS-${ride.customerId.slice(-6).toUpperCase()}`} label="Copy customer ID" />
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                                <CallLink phone={customerPhone} missing="No phone number" />
                                {ride.customerId && <Link to={`/rides?user=${ride.customerId}`} className="btn btn-default btn-sm"><RouteIcon /> Ride history</Link>}
                            </div>
                        </div>
                    </div>
                </Panel>

                <Panel title="Driver" action={ride.driverId && <ProfileLink to={`/drivers?driver=${ride.driverId}`} />}>
                    {ride.driverId ? (
                        <div className="flex items-start gap-3">
                            <Avatar name={ride.driverName} src={ride.driverPhotoUrl} size={44} />
                            <div className="min-w-0 flex-1">
                                <p className="truncate font-semibold text-fg">{ride.driverName || 'Unnamed'}</p>
                                {ride.driverRating !== null && (
                                    <p className="flex items-center gap-1 text-xs text-fg-2">
                                        <Star className="size-3.5 fill-brand text-brand" aria-hidden="true" />
                                        {ride.driverRating.toFixed(1)}{ride.driverTotalTrips !== null && ` from ${ride.driverTotalTrips.toLocaleString('en-IN')} rides`}
                                    </p>
                                )}
                                <CopyId id={ride.driverId} show={`DRV-${ride.driverId.slice(-6).toUpperCase()}`} label="Copy driver ID" />
                                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                                    {ride.vehicleDisplayName ?? vehicleLabel(ride.vehicleType) ?? 'Vehicle'}
                                    <Plate value={ride.raw.vehicleNumber} missing="No number" />
                                </p>
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                    <CallLink phone={ride.driverPhone} missing={<Private value={ride.raw.driverPhone} missing="No phone number" />} />
                                    <Link to={`/rides?driver=${ride.driverId}`} className="btn btn-default btn-sm"><RouteIcon /> Ride history</Link>
                                    <Link to={`/wallets?driver=${ride.driverId}`} className="btn btn-default btn-sm"><Wallet /> Wallet</Link>
                                </div>
                            </div>
                        </div>
                    ) : <p className="text-sm text-fg-2">No driver assigned yet.</p>}
                </Panel>

                <Stop label="Pickup" dot="bg-ok" place={ride.pickup} />
                <Stop label="Destination" dot="bg-danger" place={ride.destination} />

                <Panel title="Ride information">
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-3.5">
                        <Fact label="Ride type" keep value={vehicleLabel(ride.rideType)} />
                        <Fact label="Estimated fare" keep value={ride.fare === null ? null : formatCurrency(ride.fare)} />
                        <Fact label="Booked" keep value={formatCompact(ride.requestTime)} />
                        <Fact label="Paid by" keep value={ride.paymentMode && statusLabel(ride.paymentMode)} />
                        <Fact label="Distance" keep value={distance && `${distance}${duration ? `, about ${duration}` : ''}`} />
                        <Fact label="Payment status">
                            <span className={toneText(ride.paymentStatus === 'failed' ? 'danger' : ride.paymentStatus === 'paid' ? 'ok' : 'warn')}>
                                {statusLabel(ride.paymentStatus ?? 'pending')}
                            </span>
                        </Fact>
                    </dl>
                </Panel>

                <Panel title="Timeline"><RideTimeline ride={ride} /></Panel>
            </div>

            <section className="card flex flex-wrap items-center gap-2 p-4">
                <h3 className="mr-auto text-sm font-semibold text-fg max-sm:w-full">Actions</h3>
                {customerPhone && <a href={`tel:${customerPhone}`} className="btn btn-default"><Phone /> Call customer</a>}
                {ride.driverPhone && <a href={`tel:${ride.driverPhone}`} className="btn btn-default"><Phone /> Call driver</a>}
                <Link to={`/rides?ride=${ride.id}`} className="btn btn-default"><FileText /> Full details</Link>
                {canCancel && open && <button type="button" onClick={() => setCancelling(true)} className="btn btn-danger"><Ban /> Cancel ride</button>}
            </section>

            {cancelling && (
                <CancelDialog ride={ride} actor={actor} onClose={() => setCancelling(false)} onCancelled={onClose} />
            )}
        </div>
    );
}

function CancelDialog({ ride, actor, onClose, onCancelled }) {
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const valid = reason.trim().length >= 4;

    const submit = async (e) => {
        e.preventDefault();
        if (!valid || busy) return;
        setBusy(true);
        try {
            await cancelRideAsAdmin(ride.id, reason.trim());
            await recordAudit({
                actor, action: AUDIT_ACTIONS.RIDE_CANCELLED, targetType: 'ride',
                targetId: ride.id, targetLabel: ride.shortId,
                metadata: { reason: reason.trim(), previousStatus: ride.status },
            });
            toast.success(`${ride.shortId} cancelled`);
            onClose();
            onCancelled?.();
        } catch (error) {
            console.error('Cancel failed:', error);
            toast.error(error?.message || 'Could not cancel the ride.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog
            title={`Cancel ${ride.shortId}?`} onClose={busy ? undefined : onClose} onSubmit={submit}
            description="The rider and driver apps both see this immediately. If a driver is already carrying this passenger, call them first: cancelling does not tell them why."
            footer={(
                <>
                    <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>Keep ride</button>
                    <button type="submit" className="btn btn-alarm" disabled={!valid || busy}>
                        {busy && <Spinner />}{busy ? 'Cancelling…' : 'Cancel ride'}
                    </button>
                </>
            )}
        >
            <Field label="Reason" htmlFor="cancel-reason" hint="Recorded on the ride and in the audit log. At least 4 characters.">
                <textarea id="cancel-reason" className="field" rows={3} value={reason} autoFocus onChange={(e) => setReason(e.target.value)} />
            </Field>
        </Dialog>
    );
}
