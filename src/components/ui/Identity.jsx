import React, { useState } from 'react';
import { Check, Copy, Lock, User } from 'lucide-react';
import toast from 'react-hot-toast';
import { looksEncrypted } from '../../lib/pii';
import { toDate } from '../../lib/rideStatus';

const initials = (name) => {
    if (!name || typeof name !== 'string') return null;
    return name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || null;
};

/**
 * A person: their photo when there is one, otherwise initials taken from the
 * name already on screen. A photo that fails to load falls back the same way.
 */
export function Avatar({ name, src, size = 36, online = false, className = 'bg-raised text-fg-2' }) {
    const [broken, setBroken] = useState(null);
    const text = initials(name);
    const box = { width: size, height: size };
    return (
        <span className="relative inline-flex shrink-0" style={box}>
            {src && broken !== src ? (
                <img src={src} alt="" onError={() => setBroken(src)} style={box} className="rounded-full bg-raised object-cover" />
            ) : (
                <span
                    aria-hidden="true" style={{ ...box, fontSize: size * 0.36 }}
                    className={`grid place-items-center rounded-full leading-none font-semibold ${className}`}
                >
                    {text ?? <User className="size-1/2" />}
                </span>
            )}
            {online && (
                <span
                    role="img" aria-label="Online" title="Online"
                    className="absolute -right-px -bottom-px size-[0.6875rem] rounded-full border-2 border-surface bg-ok"
                />
            )}
        </span>
    );
}

/** Shown where a value exists but this panel holds no key to read it. */
export const Encrypted = ({ className = '' }) => (
    <span
        title="Stored encrypted by the driver app. This panel has no key to read it."
        className={`inline-flex items-center gap-1 text-xs whitespace-nowrap text-fg-3 ${className}`}
    >
        <Lock className="size-3 shrink-0" aria-hidden="true" /> Encrypted
    </span>
);

/** A value that is shown as text, as "Encrypted", or as the reason it is missing. */
export const Private = ({ value, missing = 'Not recorded' }) => {
    if (looksEncrypted(value)) return <Encrypted className="text-sm" />;
    return value ? <>{value}</> : <span className="text-fg-3">{missing}</span>;
};

/** A vehicle number drawn as the plate on the car. */
export const Plate = ({ value, missing = null }) => {
    if (looksEncrypted(value)) return <Encrypted />;
    if (!value) return missing ? <span className="text-xs text-fg-3">{missing}</span> : null;
    return <span className="plate">{value}</span>;
};

/** An id, shortened for reading, with a button that copies the whole of it. */
export function CopyId({ id, show, label = 'Copy ID', className = 'text-xs text-fg-3' }) {
    const [copied, setCopied] = useState(false);
    if (!id) return null;

    const copy = async (event) => {
        event.stopPropagation();
        try {
            await navigator.clipboard.writeText(id);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch {
            toast.error('Could not copy it.');
        }
    };

    const Icon = copied ? Check : Copy;
    return (
        <span className={`inline-flex min-w-0 items-center gap-0.5 font-mono ${className}`}>
            <span className="truncate" title={id}>{show ?? id}</span>
            <button
                type="button" onClick={copy} aria-label={copied ? 'Copied' : label} title={label}
                className="tap grid size-6 shrink-0 place-items-center rounded-md text-fg-3 hover:bg-raised hover:text-fg"
            >
                <Icon className={`size-3.5 ${copied ? 'text-ok' : ''}`} />
            </button>
        </span>
    );
}

/** One labelled fact. Renders nothing when there is nothing to say. */
export const Fact = ({ label, children, value = children, mono = false, keep = false, className = '' }) => {
    const missing = value === null || value === undefined || value === '';
    if (missing && !keep) return null;
    return (
        <div className={`min-w-0 ${className}`}>
            <dt className="label">{label}</dt>
            <dd className={`text-sm break-words text-fg ${mono ? 'font-mono text-xs leading-5' : ''}`}>
                {missing ? <span className="text-fg-3">Not recorded</span> : value}
            </dd>
        </div>
    );
};

/** A date over its time, for a table column. */
export const DateCell = ({ value, missing = 'Not recorded' }) => {
    const date = toDate(value);
    if (!date) return <span className="text-fg-3">{missing}</span>;
    return (
        <>
            <p className="whitespace-nowrap">{date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
            <p className="text-xs whitespace-nowrap text-fg-3">{date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</p>
        </>
    );
};
