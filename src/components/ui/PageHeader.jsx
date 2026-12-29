import React, { useEffect } from 'react';

/**
 * The top of every page: what this is, one line about it, and its actions.
 * `tab` names the browser tab where the heading itself would not.
 */
export default function PageHeader({ title, tab = title, children, live = false, actions = null }) {
    useEffect(() => { document.title = `${tab} | FirstCabs Admin`; }, [tab]);

    return (
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h1 className="text-xl font-semibold text-fg sm:text-2xl">{title}</h1>
                    {live && <span className="live">Live</span>}
                </div>
                {children && <p className="mt-0.5 max-w-[70ch] text-fg-2">{children}</p>}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
    );
}
