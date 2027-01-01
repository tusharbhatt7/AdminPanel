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
            <span className="text-xs font-medium text-fg-2">{label}</span>
            {loading
                ? <span className="skeleton my-1 h-7 w-20" />
                : <span className="text-xl font-semibold text-fg @lg:text-2xl">{value}</span>}
            {note !== undefined && (
                <span className={`min-h-4 text-xs ${noteTone ? toneText(noteTone) : 'text-fg-3'}`}>
                    {!loading && note}
                </span>
            )}
        </>
    );
    const shell = 'flex min-w-0 flex-col gap-1 bg-surface p-4 @lg:px-6 @lg:py-5';
    return to
        ? <Link to={to} className={`${shell} group relative -outline-offset-2 transition-colors duration-150 hover:bg-hover
            after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:bg-brand after:transition-transform after:duration-200 hover:after:scale-x-100`}>{body}</Link>
        : <div className={shell}>{body}</div>;
}

/** One figure on a pane of glass, for the head of a page. */
export function GlassStat({ label, value, note, loading = false, to }) {
    const body = (
        <>
            <span className="text-xs font-medium text-fg-2">{label}</span>
            {loading
                ? <span className="skeleton my-1 h-7 w-16" />
                : <span className="text-xl font-semibold text-fg sm:text-2xl">{value}</span>}
            <span className="min-h-4 text-xs text-fg-3">{!loading && note}</span>
        </>
    );
    const shell = 'glass flex min-w-0 flex-col gap-1 p-4 sm:px-5';
    return to ? <Link to={to} className={shell}>{body}</Link> : <div className={shell}>{body}</div>;
}

/** The one figure a page is about, set directly on the frame. */
export const HeadlineStat = ({ label, value, note, loading = false }) => (
    <div className="flex min-w-0 flex-col gap-1">
        <span className="text-sm font-medium text-fg-2">{label}</span>
        {loading
            ? <span className="skeleton my-2 h-10 w-56 max-w-full" />
            : <span className="truncate text-4xl font-semibold tracking-tight text-fg sm:text-hero">{value}</span>}
        <span className="min-h-5 text-sm text-fg-3">{!loading && note}</span>
    </div>
);
