import React from 'react';
import DailyChart from './DailyChart';

// Colours belong to the outcome, never to its position, and the order is fixed.
const SERIES = [
    { key: 'completed', label: 'Completed', color: 'var(--c-series-completed)' },
    { key: 'ongoing', label: 'Ongoing', color: 'var(--c-series-active)' },
    { key: 'pending', label: 'Pending', color: 'var(--c-series-pending)' },
    { key: 'cancelled', label: 'Cancelled', color: 'var(--c-series-cancelled)' },
];

const count = (n) => n.toLocaleString('en-IN');

/** Daily rides split by outcome. */
export default function RidesOverviewChart({ days, period, loading = false }) {
    const totals = SERIES.map((s) => ({ ...s, total: (days ?? []).reduce((sum, d) => sum + d[s.key], 0) }));
    const all = totals.reduce((sum, s) => sum + s.total, 0);

    return (
        <section className="card p-4 sm:p-6">
            <header className="flex items-center justify-between gap-3">
                <h2 className="card-title">Rides overview</h2>
                <span className="label">{period}</span>
            </header>

            {loading ? <div className="skeleton mt-4 h-64" /> : (
                <>
                    <div className="mt-1 mb-6 flex min-h-13 flex-wrap items-center justify-between gap-x-6 gap-y-2">
                        <p className="text-2xl font-semibold text-fg">{count(all)}</p>
                        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-2">
                            {totals.map((s) => (
                                <li key={s.key} className="flex items-center gap-1.5">
                                    <span className="size-2 rounded-[2px]" style={{ background: s.color }} />
                                    {s.label} <span className="font-medium text-fg tabular-nums">{count(s.total)}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <DailyChart days={days} series={SERIES} format={count} whole label={`Rides per day by outcome, ${period.toLowerCase()}`} />
                </>
            )}
        </section>
    );
}
