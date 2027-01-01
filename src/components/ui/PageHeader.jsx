import React, { useEffect } from 'react';

/**
 * The top of every page: what this is, one line about it, and its actions. It
 * is part of the dark frame, and a card that follows it rises over its edge.
 * `tab` names the browser tab where the heading itself would not. `children`
 * is the line of text; `summary` is for figures that belong up here.
 */
export default function PageHeader({ title, tab = title, children, live = false, actions = null, summary = null }) {
    useEffect(() => { document.title = `${tab} | FirstCabs Admin`; }, [tab]);

    return (
        <header className="hero dark">
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <h1 className="text-xl font-semibold text-fg sm:text-2xl">{title}</h1>
                        {live && <span className="live">Live</span>}
                    </div>
                    {children && <p className="mt-1 max-w-[70ch] text-fg-2">{children}</p>}
                </div>
                {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
            </div>
            {summary && <div className="mt-6 lg:mt-8">{summary}</div>}
        </header>
    );
}
