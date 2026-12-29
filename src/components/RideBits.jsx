import React from 'react';
import { Check, X } from 'lucide-react';
import { rideTimeline } from '../lib/activeRides';
import { formatCompact, toDate } from '../lib/rideStatus';

/** Small pieces shared by every screen that shows a ride. Each takes a ride from normaliseRide. */

/** "Saket to Cyber Hub" on one line. Each end shortens on its own, so both stay readable. */
export const RouteLine = ({ ride }) => (
    <span className="flex min-w-0 gap-[0.35em]">
        <span className="min-w-0 truncate">{ride.pickup.address ?? 'Pickup not recorded'}</span>
        <span className="shrink-0 text-fg-3">to</span>
        <span className="min-w-0 truncate">{ride.destination.address ?? 'drop not recorded'}</span>
    </span>
);

/** What has happened on a ride, in order. */
export function RideTimeline({ ride }) {
    const steps = rideTimeline(ride).map((step) => ({ ...step, time: toDate(step.at) }));
    // A gap before a step that did happen was never written down; one after
    // the last step is still to come.
    const last = steps.findLastIndex((step) => step.time);

    return (
        <ol className="flex flex-col gap-3">
            {steps.map((step, i) => {
                const cancelled = step.tone === 'danger';
                const Icon = cancelled ? X : Check;
                return (
                    <li key={step.key} className="flex items-center gap-2.5 text-sm">
                        <span
                            aria-hidden="true"
                            className={`grid size-[1.125rem] shrink-0 place-items-center rounded-full ${
                                cancelled ? 'bg-danger text-surface' : step.time ? 'bg-ok text-surface' : 'border border-line-strong'
                            }`}
                        >
                            {(cancelled || step.time) && <Icon className="size-3" strokeWidth={3} />}
                        </span>
                        <span className={step.time || cancelled ? 'text-fg' : 'text-fg-3'}>{step.label}</span>
                        <span className="ml-auto text-xs whitespace-nowrap text-fg-3 tabular-nums">
                            {step.time ? formatCompact(step.time) : i < last || cancelled ? 'Not recorded' : 'Not yet'}
                        </span>
                    </li>
                );
            })}
        </ol>
    );
}
