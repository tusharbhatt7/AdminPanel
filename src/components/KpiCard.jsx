import React from 'react';
import { Delta, GlassStat, HeadlineStat, Stat } from './ui';

const LOOK = { grid: Stat, glass: GlassStat, headline: HeadlineStat };

const count = (n) => n.toLocaleString('en-IN');

/**
 * One headline figure.
 *
 * `kpi` is { value, change }. Point-in-time states (active rides, drivers
 * online) have no history to compare against, so they carry a `note` instead
 * of a trend rather than a made-up one. `look` is where it sits: in the grid,
 * on glass, or as the headline.
 */
export default function KpiCard({ label, kpi, to, note, upIsGood = true, format = count, loading = false, look = 'grid' }) {
    const Figure = LOOK[look];
    const trend = typeof kpi?.change === 'number'
        ? <span className="inline-flex flex-wrap items-center gap-x-1.5"><Delta change={kpi.change} upIsGood={upIsGood} /> {note ?? 'this period'}</span>
        : note ?? 'nothing earlier to compare';

    return <Figure label={label} value={format(kpi?.value ?? 0)} note={trend} to={to} loading={loading} />;
}
