import React from 'react';
import { Link } from 'react-router-dom';
import { toneDot } from '../lib/tones';

/**
 * Related figures that only make sense together — driver states, or customer
 * cohorts. A figure with no backing field renders as an em dash with a reason,
 * never as a zero, which would read as a real measurement.
 */
export default function BreakdownPanel({ title, viewAllTo, items, loading = false }) {
    return (
        <section className="card flex-1 p-4 sm:p-6">
            <header className="flex items-center justify-between gap-3">
                <h2 className="card-title">{title}</h2>
                {viewAllTo && <Link to={viewAllTo} className="link text-sm" aria-label={`View all, ${title.toLowerCase()}`}>View all</Link>}
            </header>

            <dl className="mt-3.5 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
                {items.map((item) => {
                    const known = typeof item.value === 'number';
                    return (
                        <div key={item.label} className="flex min-w-0 flex-col-reverse gap-0.5" title={known ? undefined : item.unavailable}>
                            <dt className="flex items-center gap-1.5 text-xs text-fg-3">
                                {item.tone && <span className={`size-1.5 shrink-0 rounded-full ${toneDot(item.tone)}`} />}
                                {item.label}{!loading && !known && ', not recorded'}
                            </dt>
                            <dd className={`text-xl leading-[1.625rem] font-semibold ${known ? 'text-fg' : 'text-fg-3'}`}>
                                {loading ? <span className="skeleton block h-6 w-12" /> : known ? item.value.toLocaleString('en-IN') : '—'}
                            </dd>
                        </div>
                    );
                })}
            </dl>
        </section>
    );
}
