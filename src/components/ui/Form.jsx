import React from 'react';
import { Search, X } from 'lucide-react';

/** A labelled control with its hint or its error underneath. */
export function Field({ label, htmlFor, hint, error, required = false, className = '', children }) {
    return (
        <div className={`min-w-0 ${className}`}>
            <label className="field-label" htmlFor={htmlFor}>
                {label}{required && <span className="text-fg-3" aria-hidden="true"> *</span>}
            </label>
            {children}
            {error
                ? <p id={`${htmlFor}-note`} className="field-error">{error}</p>
                : hint && <p id={`${htmlFor}-note`} className="field-hint">{hint}</p>}
        </div>
    );
}

export function SearchField({ value, onChange, placeholder, label = placeholder, id, className = 'w-full sm:max-w-sm' }) {
    return (
        <div className={`relative ${className}`}>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-3" aria-hidden="true" />
            <input
                id={id} type="search" value={value} onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder} aria-label={label} autoComplete="off"
                className="field pr-9 pl-9"
            />
            {value && (
                <button
                    type="button" onClick={() => onChange('')} aria-label="Clear search"
                    className="absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 place-items-center rounded-md text-fg-3 hover:bg-raised hover:text-fg"
                >
                    <X className="size-4" />
                </button>
            )}
        </div>
    );
}

/** A setting that is on or off. */
export const Switch = ({ checked, onChange, disabled = false, children, className = '' }) => (
    <label className={`inline-flex min-h-9 items-center gap-2.5 text-sm text-fg select-none ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'} ${className}`}>
        <input
            type="checkbox" role="switch" className="switch" checked={checked} disabled={disabled}
            onChange={(e) => onChange(e.target.checked)}
        />
        {children}
    </label>
);

/** Two or three choices where one is always picked. Long labels: pass `max-sm:flex-col`. */
export const Segmented = ({ options, value, onChange, label, disabled = false, className = '' }) => (
    <div role="group" aria-label={label} className={`flex gap-1 rounded-lg bg-raised p-1 ${className}`}>
        {options.map((option) => (
            <button
                key={option.label} type="button" aria-pressed={option.value === value} disabled={disabled} onClick={() => onChange(option.value)}
                className={`min-h-8 grow basis-auto rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors duration-150 disabled:opacity-60 pointer-coarse:min-h-10 ${
                    option.value === value ? 'bg-surface text-fg shadow-card ring-1 ring-line-strong' : 'text-fg-2 enabled:hover:text-fg'
                }`}
            >
                {option.label}
            </button>
        ))}
    </div>
);
