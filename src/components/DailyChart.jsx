import React, { useState } from 'react';

const NICE = [1, 2, 2.5, 5, 10];

/** Gridlines at round numbers, with the tallest bar just under the last one. */
const scaleFor = (peak, whole) => {
    if (peak <= 0) return { top: 1, ticks: [0, 1] };
    const rough = peak / 3;
    const power = 10 ** Math.floor(Math.log10(rough));
    let step = NICE.find((n) => n * power >= rough) * power;
    if (whole) step = Math.max(1, Math.ceil(step));
    const count = Math.ceil(peak / step);
    return { top: count * step, ticks: Array.from({ length: count + 1 }, (_, i) => i * step) };
};

const dayLabel = (date) => date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** Up to five days to name, evenly spaced and counted back from the last one. */
const labelledDays = (count) => {
    const step = Math.max(1, Math.ceil((count - 1) / 4));
    return Array.from({ length: Math.ceil(count / step) }, (_, i) => count - 1 - i * step).reverse();
};

/**
 * One bar per day, stacked when there is more than one series.
 *
 * Bars rather than lines: activity here is bursty, most days in a window can
 * be empty, and a line would draw slopes through gaps that are really zero.
 *
 * Hover, tap, or focus the plot and use the arrow keys to read a day. The same
 * figures are in a table for screen readers.
 */
export default function DailyChart({ days, series, label, format, axisFormat = format, whole = false }) {
    const [active, setActive] = useState(null);

    const totalOf = (day) => series.reduce((sum, s) => sum + day[s.key], 0);
    const { top, ticks } = scaleFor(Math.max(0, ...days.map(totalOf)), whole);
    const last = days.length - 1;
    const at = active === null ? null : Math.min(active, last);

    const onKeyDown = (event) => {
        const from = at ?? last;
        const next = { ArrowLeft: Math.max(from - 1, 0), ArrowRight: Math.min(from + 1, last), Home: 0, End: last }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        setActive(next);
    };

    return (
        <figure className="min-w-0">
            <div className="flex gap-3">
                <div aria-hidden="true" className="relative h-44 w-9 shrink-0 text-right text-xs text-fg-3 tabular-nums">
                    {ticks.map((t) => (
                        <span key={t} className="absolute right-0 translate-y-1/2 leading-none" style={{ bottom: `${(t / top) * 100}%` }}>
                            {axisFormat(t)}
                        </span>
                    ))}
                </div>

                <div
                    role="group" aria-label={`${label}. Use the left and right arrow keys to read each day.`} tabIndex={0}
                    onKeyDown={onKeyDown} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setActive((was) => was ?? last); }}
                    onBlur={() => setActive(null)}
                    onPointerLeave={(e) => { if (e.pointerType !== 'touch') setActive(null); }}
                    className="relative h-44 min-w-0 flex-1 rounded-sm"
                >
                    {ticks.map((t) => (
                        <span
                            key={t} aria-hidden="true" style={{ bottom: `${(t / top) * 100}%` }}
                            className={`absolute inset-x-0 h-px translate-y-1/2 ${t === 0 ? 'bg-line-strong' : 'bg-grid'}`}
                        />
                    ))}

                    <div aria-hidden="true" className="absolute inset-0 flex">
                        {days.map((day, i) => {
                            const total = totalOf(day);
                            return (
                                <div
                                    key={day.date.toISOString()} onPointerEnter={() => setActive(i)} onClick={() => setActive(i)}
                                    className={`flex min-w-0 flex-1 items-end justify-center rounded-t-md transition-opacity duration-150 ${i === at ? 'bg-fg/[0.06]' : at !== null ? 'opacity-45' : ''}`}
                                >
                                    {total > 0 && (
                                        // Reversed so the first series sits on the baseline. The gap shows
                                        // the card behind it, which keeps touching colours apart.
                                        <div
                                            className="flex w-[64%] max-w-6 flex-col-reverse gap-0.5 overflow-hidden rounded-t bg-surface"
                                            style={{ height: `max(${(total / top) * 100}%, 3px)` }}
                                        >
                                            {series.filter((s) => day[s.key] > 0).map((s) => (
                                                <span key={s.key} className="min-h-0.5" style={{ flex: `${day[s.key]} 1 0`, background: s.color }} />
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    {at !== null && (
                        <div
                            aria-hidden="true" className="chart-tip -top-3"
                            style={{ left: `${((at + 0.5) / days.length) * 100}%`, transform: `translate(-${((at + 0.5) / days.length) * 100}%, -100%)` }}
                        >
                            <p className="font-medium text-fg-2">{dayLabel(days[at].date)}</p>
                            {series.length === 1 ? (
                                <p className="text-sm font-semibold tabular-nums">{format(days[at][series[0].key])}</p>
                            ) : totalOf(days[at]) === 0 ? (
                                <p className="text-fg-3">None that day</p>
                            ) : (
                                <ul className="mt-0.5 flex gap-3">
                                    {series.filter((s) => days[at][s.key] > 0).map((s) => (
                                        <li key={s.key} className="flex items-center gap-1.5">
                                            <span className="size-2 rounded-[2px]" style={{ background: s.color }} />
                                            <span className="font-semibold tabular-nums">{format(days[at][s.key])}</span>
                                            <span className="text-fg-2">{s.label.toLowerCase()}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    )}
                </div>
            </div>

            <div aria-hidden="true" className="relative mt-2 ml-12 h-4 text-xs leading-4 text-fg-3">
                {/* Under its bar, but never past the right edge of the plot. */}
                {labelledDays(days.length).map((i) => (
                    <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `min(${((i + 0.5) / days.length) * 100}%, 100% - 1.25rem)` }}>
                        {dayLabel(days[i].date)}
                    </span>
                ))}
            </div>

            <table className="sr-only">
                <caption>{label}</caption>
                <thead><tr><th scope="col">Day</th>{series.map((s) => <th key={s.key} scope="col">{s.label}</th>)}</tr></thead>
                <tbody>
                    {days.map((day) => (
                        <tr key={day.date.toISOString()}>
                            <th scope="row">{dayLabel(day.date)}</th>
                            {series.map((s) => <td key={s.key}>{format(day[s.key])}</td>)}
                        </tr>
                    ))}
                </tbody>
            </table>
        </figure>
    );
}
