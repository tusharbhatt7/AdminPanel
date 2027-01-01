import React from 'react';
import { toneText } from '../../lib/tones';

/**
 * A row of views, one of them current. `count` is optional; `tone` colours the
 * count when the number is a reason to look.
 */
export default function Tabs({ tabs, value, onChange, label, className = '' }) {
    return (
        <div role="group" aria-label={label} className={`flex gap-6 overflow-x-auto border-b border-line ${className}`}>
            {tabs.map((tab) => {
                const active = tab.key === value;
                return (
                    <button
                        key={tab.key} type="button" aria-pressed={active} onClick={() => onChange(tab.key)}
                        className={`flex h-11 shrink-0 items-center gap-1.5 border-b-2 text-sm font-medium whitespace-nowrap
                            -outline-offset-2 transition-colors duration-150 ${
                            active ? 'border-brand text-fg' : 'border-transparent text-fg-2 hover:border-line-strong hover:text-fg'
                        }`}
                    >
                        {tab.label}
                        {typeof tab.count === 'number' && (
                            <span className={`min-w-5 rounded-full bg-raised px-1.5 text-center text-xs leading-5 tabular-nums ${tab.tone ? toneText(tab.tone) : 'text-fg-2'}`}>{tab.count}</span>
                        )}
                    </button>
                );
            })}
        </div>
    );
}
