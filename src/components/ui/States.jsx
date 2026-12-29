import React from 'react';
import Banner from './Banner';

/** Nothing to show, and why. */
export function Empty({ icon, title, children, action = null, className = '' }) {
    const Icon = icon;
    return (
        <div className={`flex flex-col items-center justify-center px-6 py-12 text-center ${className}`}>
            {Icon && (
                <span className="mb-3 grid size-11 place-items-center rounded-full bg-raised text-fg-3">
                    <Icon className="size-5" aria-hidden="true" />
                </span>
            )}
            {title && <p className="text-sm font-medium text-fg">{title}</p>}
            {children && <div className={`max-w-[46ch] text-sm text-fg-2 ${title ? 'mt-0.5' : ''}`}>{children}</div>}
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}

export const Spinner = ({ className = '' }) => <span className={`spinner ${className}`} aria-hidden="true" />;

/** Filling a page or a panel while the first answer is on its way. */
export const PageSpinner = ({ className = 'min-h-[50vh]' }) => (
    <div role="status" aria-label="Loading" className={`grid place-items-center text-fg-3 ${className}`}>
        <Spinner className="size-6" />
    </div>
);

export const SkeletonCards = ({ rows = 3, className = 'h-20' }) => (
    <div role="status" aria-label="Loading" className="flex flex-col gap-2.5">
        {Array.from({ length: rows }).map((_, i) => <div key={i} className={`skeleton rounded-xl ${className}`} />)}
    </div>
);

/** A read that failed, in words that say what to do about it. */
export const LoadError = ({ error, what }) => (
    <Banner tone="danger">
        <strong>{what} could not be loaded.</strong>{' '}
        {error?.code === 'permission-denied' && 'The Firestore rules refused this read.'}
        {error?.code === 'failed-precondition' && 'A Firestore index is missing or still building.'}
        {!['permission-denied', 'failed-precondition'].includes(error?.code) && (error?.message || 'Check the connection and reload.')}
    </Banner>
);
