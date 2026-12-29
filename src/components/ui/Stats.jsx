import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { toneText } from '../../lib/tones';

/**
 * Figures that are read together, in one panel split by hairlines. Two or four
 * across, by the room the panel has rather than the size of the window: the
 * same panel sits in a page and in a drawer.
 */
export const StatGrid = ({ children, className = '' }) => (
    <section className={`card @container overflow-hidden ${className}`}>
        <div className="grid grid-cols-2 gap-px bg-line @3xl:grid-cols-4">{children}</div>
    </section>
);

/** A percentage change, coloured by whether it is good news rather than by its direction. */
export function Delta({ change, upIsGood = true }) {
    if (typeof change !== 'number') return null;
    const up = change >= 0;
    const Arrow = up ? ArrowUp : ArrowDown;
    const tone = change === 0 ? 'neutral' : up === upIsGood ? 'ok' : 'danger';
    return (
        <span className={`inline-flex items-center gap-0.5 text-xs font-medium tracking-normal ${toneText(tone)}`}>
            {change !== 0 && <Arrow className="size-3.5" aria-label={up ? 'Up' : 'Down'} />}
            {Math.abs(change).toLocaleString('en-IN')}%
        </span>
    );
}

export function Stat({ label, value, note, noteTone, loading = false, to }) {
    const body = (
        <>
            <span className="text-xs text-fg-2 @lg:text-[0.8125rem]">{label}</span>
            {loading
                ? <span className="skeleton my-1 h-7 w-20" />
                : <span className="text-xl font-semibold text-fg @lg:text-3xl @3xl:text-2xl @5xl:text-3xl">{value}</span>}
            {note !== undefined && (
                <span className={`min-h-[1.125rem] text-xs ${noteTone ? toneText(noteTone) : 'text-fg-3'}`}>
                    {!loading && note}
                </span>
            )}
        </>
    );
    const shell = 'flex min-w-0 flex-col gap-0.5 bg-surface px-4 py-3.5 @lg:gap-1 @lg:px-5 @lg:py-4';
    return to
        ? <Link to={to} className={`${shell} -outline-offset-2 transition-colors duration-150 hover:bg-hover`}>{body}</Link>
        : <div className={shell}>{body}</div>;
}
