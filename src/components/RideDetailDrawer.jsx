import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ExternalLink, Route } from 'lucide-react';
import { statusStyle, statusLabel, formatAge, formatCurrency, isStaleActive, STALE_ACTIVE_HOURS } from '../lib/rideStatus';
import { vehicleLabel } from '../lib/vehicles';
import { RideTimeline } from './RideBits';
import { Banner, CopyId, Drawer, Fact, Plate } from './ui';

const Section = ({ title, action = null, children }) => (
    <section className="card p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="card-title">{title}</h3>
            {action}
        </div>
        {children}
    </section>
);

const ProfileLink = ({ to }) => (
    <Link to={to} className="link inline-flex items-center gap-1 text-sm">View profile <ArrowUpRight className="size-4" /></Link>
);

const HistoryLink = ({ to }) => (
    <Link to={to} className="btn btn-default btn-sm mt-3"><Route /> Ride history</Link>
);

const Place = ({ label, dot, name, address, lat, lng }) => (
    <div className="flex items-start gap-3">
        <span className={`mt-[1.625rem] size-2 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
        <div className="min-w-0 flex-1">
            <p className="label">{label}</p>
            <p className="text-sm font-medium text-fg">{name || address || <span className="font-normal text-fg-3">Not recorded</span>}</p>
            {name && address && name !== address && <p className="text-xs text-fg-2">{address}</p>}
        </div>
        {lat !== null && lng !== null && (
            <a
                href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`} target="_blank" rel="noreferrer"
                aria-label={`Open the ${label.toLowerCase()} in Google Maps`} className="btn btn-default btn-sm mt-1"
            >
                Map <ExternalLink />
            </a>
        )}
    </div>
);

/** One ride's record. Takes a ride from normaliseRide; mount it only while it is open. */
export default function RideDetailDrawer({ ride, onClose }) {
    const { raw } = ride;
    const stalled = isStaleActive(ride) && !['completed', 'cancelled'].includes(ride.status);

    return (
        <Drawer
            title={`Ride ${ride.shortId}`} onClose={onClose}
            header={(
                <>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <h2 className="text-xl font-semibold text-fg">{formatCurrency(ride.fare)}</h2>
                        <span className={statusStyle(ride.status)}>{statusLabel(ride.status)}</span>
                        {ride.dispatchStatus && <span className="pill pill-tag pill-neutral">Dispatch: {statusLabel(ride.dispatchStatus)}</span>}
                    </div>
                    <p className="mt-0.5 text-sm text-fg-2">
                        <span className="mr-2.5 font-mono text-xs text-fg">{ride.shortId}</span>
                        {ride.vehicleDisplayName ?? vehicleLabel(ride.vehicleType) ?? 'Ride'}, {formatAge(ride.requestTime)}
                    </p>
                </>
            )}
        >
            {stalled && (
                <Banner tone="warn">
                    <strong>This ride has been open for more than {STALE_ACTIVE_HOURS} hours.</strong>{' '}
                    Neither app closes a ride by itself, so it is most likely abandoned.
                </Banner>
            )}

            <Section title="Route">
                <div className="flex flex-col gap-3">
                    <Place label="Pickup" dot="bg-ok" name={raw.pickupName} address={raw.pickupAddress} {...pointOf(ride.pickup)} />
                    <Place label="Destination" dot="bg-danger" name={raw.destName} address={ride.destination.address} {...pointOf(ride.destination)} />
                </div>
            </Section>

            <Section title="Fare and payment">
                <dl className="grid grid-cols-3 gap-4">
                    <Fact label="Fare" keep value={ride.fare === null ? null : formatCurrency(ride.fare)} />
                    <Fact label="Paid by" keep value={ride.paymentMode && statusLabel(ride.paymentMode)} />
                    <Fact label="Payment" keep value={ride.paymentStatus ? statusLabel(ride.paymentStatus) : ride.paymentCollected ? 'Collected' : null} />
                </dl>
            </Section>

            <Section title="Driver" action={ride.driverId && <ProfileLink to={`/drivers?driver=${ride.driverId}`} />}>
                {ride.driverId ? (
                    <>
                        <dl className="grid grid-cols-2 gap-4">
                            <Fact label="Name" keep value={ride.driverName} />
                            <Fact label="Vehicle" keep value={(ride.vehicleDisplayName || raw.vehicleNumber) && (
                                <span className="flex flex-wrap items-center gap-2">{ride.vehicleDisplayName}<Plate value={raw.vehicleNumber} /></span>
                            )} />
                            <Fact label="Driver ID" className="col-span-2" value={<CopyId id={ride.driverId} label="Copy driver ID" className="max-w-full text-xs text-fg" />} />
                        </dl>
                        <HistoryLink to={`/rides?driver=${ride.driverId}`} />
                    </>
                ) : <p className="text-sm text-fg-2">No driver was assigned.</p>}
            </Section>

            <Section title="Customer" action={ride.customerId && <ProfileLink to={`/customers?customer=${ride.customerId}`} />}>
                <dl className="grid grid-cols-2 gap-4">
                    <Fact label="Name" value={ride.customerName} />
                    <Fact label="Email" keep value={ride.customerEmail} className="max-sm:col-span-2" />
                    <Fact label="Customer ID" keep className="col-span-2" value={ride.customerId && <CopyId id={ride.customerId} label="Copy customer ID" className="max-w-full text-xs text-fg" />} />
                </dl>
                {ride.customerId && <HistoryLink to={`/rides?user=${ride.customerId}`} />}
            </Section>

            <Section title="Timeline">
                <RideTimeline ride={ride} />
                <dl className="mt-4 grid gap-4 border-t border-line pt-3">
                    <Fact label="Reason for cancelling" value={ride.cancelReason} />
                    <Fact label="Ride ID" value={<CopyId id={ride.id} label="Copy ride ID" className="max-w-full text-xs text-fg" />} />
                </dl>
            </Section>
        </Drawer>
    );
}

const pointOf = ({ lat, lng }) => ({ lat, lng });
