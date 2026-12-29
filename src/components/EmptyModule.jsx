import React from 'react';
import { PageHeader } from './ui';

/**
 * A module whose Firestore collection does not exist yet. It says exactly what
 * is missing and what would have to be written, rather than showing zeroes that
 * would read as real measurements.
 */
export default function EmptyModule({ title, collection, description, needs = [] }) {
    return (
        <div className="flex flex-col gap-5">
            <PageHeader title={title}>This module is not built yet.</PageHeader>

            <section className="card max-w-2xl p-5 sm:p-6">
                <p className="max-w-[60ch] text-fg-2">{description}</p>

                <dl className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line pt-4 text-sm">
                    <dt className="text-fg-3">Backing collection</dt>
                    <dd className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-xs text-fg">{collection}</span>
                        <span className="pill pill-neutral">Does not exist</span>
                    </dd>
                </dl>

                {needs.length > 0 && (
                    <div className="mt-4 border-t border-line pt-4">
                        <h2 className="text-sm font-medium text-fg">To switch this on</h2>
                        <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-sm text-fg-2 marker:text-fg-3">
                            {needs.map((n) => <li key={n}>{n}</li>)}
                        </ul>
                    </div>
                )}
            </section>
        </div>
    );
}
