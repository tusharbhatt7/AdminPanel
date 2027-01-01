import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { toneDot } from '../lib/tones';

// Short enough to sit under the number, and right for one as well as many.
const WORDS = {
    'pending-drivers': ['driver to verify', 'drivers to verify'],
    stalled: ['ride stuck open', 'rides stuck open'],
    'low-ratings': ['low-rating review', 'low-rating reviews'],
    'failed-payments': ['payment not successful', 'payments not successful'],
    suspended: ['driver suspended', 'drivers suspended'],
};

const wordsFor = (action) => WORDS[action.key]?.[action.count === 1 ? 0 : 1] ?? action.label;

/** What is waiting for somebody, each part a link to where it is handled. */
export default function ActionRequired({ actions, loading = false }) {
    return (
        <section className="glass flex flex-col overflow-hidden lg:flex-row lg:items-stretch">
            <h2 className="card-title flex shrink-0 items-center px-4 sm:px-6 pt-4 lg:py-3.5">Action required</h2>

            {loading ? (
                <div className="flex-1 p-4"><div className="skeleton h-11" /></div>
            ) : actions.length === 0 ? (
                <p className="flex items-center gap-2 px-4 sm:px-6 pt-1.5 pb-4 text-sm text-fg-2 lg:border-l lg:border-white/10 lg:py-3.5">
                    <CheckCircle2 className="size-4 text-ok" aria-hidden="true" /> Nothing needs your attention right now.
                </p>
            ) : (
                // The negative margin tucks the outer hairlines under the card's edge,
                // so the dividers stay right however the items wrap.
                <ul className="-mr-px -mb-px grid flex-1 grid-cols-2 max-lg:mt-2.5 max-lg:border-t max-lg:border-white/10 sm:grid-cols-3 lg:flex">
                    {actions.map((action) => (
                        <li key={action.key} className="flex min-w-0 flex-1 border-r border-b border-white/10 lg:border-r-0 lg:border-l">
                            <Link to={action.to} className="flex min-w-0 flex-1 flex-col px-4 sm:px-6 py-3 -outline-offset-2 transition-colors duration-100 hover:bg-white/10 lg:px-4">
                                <span className="flex items-center gap-2 text-lg font-semibold text-fg">
                                    <span className={`size-1.5 shrink-0 rounded-full ${toneDot(action.tone)}`} />
                                    {action.count.toLocaleString('en-IN')}
                                </span>
                                <span className="text-xs text-fg-2">{wordsFor(action)}</span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
