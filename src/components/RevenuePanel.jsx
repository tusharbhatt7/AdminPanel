import React from 'react';
import DailyChart from './DailyChart';
import { Delta } from './ui';

const SERIES = [{ key: 'revenue', label: 'Revenue', color: 'var(--c-series-active)' }];

const money = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** ₹15k, ₹2.5L, ₹1.2Cr: short enough for an axis, in the units people here use. */
const shortMoney = (n) => {
    const [size, unit] = n >= 1e7 ? [1e7, 'Cr'] : n >= 1e5 ? [1e5, 'L'] : n >= 1e3 ? [1e3, 'k'] : [1, ''];
    return `₹${Number((n / size).toFixed(1)).toLocaleString('en-IN')}${unit}`;
};

/** Daily revenue from completed-ride fares. */
export default function RevenuePanel({ days, change, period, loading = false }) {
    const total = (days ?? []).reduce((sum, d) => sum + d.revenue, 0);
    const earning = (days ?? []).filter((d) => d.revenue > 0).length;

    return (
        <section className="card p-5 pt-4">
            <header className="flex items-center justify-between gap-3">
                <h2 className="card-title">Revenue overview</h2>
                <span className="label">{period}</span>
            </header>

            {loading ? <div className="skeleton mt-4 h-64" /> : (
                <>
                    <div className="mt-1 mb-6 flex min-h-13 flex-wrap items-center justify-between gap-x-6 gap-y-2">
                        <p className="flex items-baseline gap-2.5 text-2xl font-semibold text-fg">
                            {money(total)}
                            <Delta change={change} />
                        </p>
                        <p className="text-xs text-fg-3">Fares of completed rides, {earning} of {days.length} days earned</p>
                    </div>
                    <DailyChart days={days} series={SERIES} format={money} axisFormat={shortMoney} label={`Revenue per day, ${period.toLowerCase()}`} />
                </>
            )}
        </section>
    );
}
