import React from 'react';
import { Link } from 'react-router-dom';

/**
 * A short, newest-first list on the dashboard: what it was on the left, how
 * much and in what state on the right.
 *
 * `item(row)` returns { title, detail, value, status, to, action }. With `to`,
 * the whole row opens that record; `action` stays clickable on its own.
 */
export default function RecentList({ title, viewAllTo, rows, loading = false, empty, skeletonRows = 5, item }) {
    return (
        <section className="card flex flex-col overflow-hidden">
            <header className="flex items-center justify-between gap-3 px-4 sm:px-6 pt-4 pb-2">
                <h2 className="card-title">{title}</h2>
                {viewAllTo && <Link to={viewAllTo} className="link text-sm" aria-label={`View all, ${title.toLowerCase()}`}>View all</Link>}
            </header>

            {loading ? (
                <div className="flex flex-col gap-4 px-4 sm:px-6 pt-2 pb-6">
                    {Array.from({ length: skeletonRows }).map((_, i) => <div key={i} className="skeleton h-10" />)}
                </div>
            ) : rows.length === 0 ? (
                <p className="grid flex-1 place-items-center px-4 sm:px-6 pt-6 pb-10 text-center text-sm text-fg-2">{empty}</p>
            ) : (
                <ul className="divide-y divide-line">
                    {rows.map((row, i) => {
                        const it = item(row);
                        return (
                            <li key={row.id ?? i} className={`relative flex min-h-[4.1875rem] items-center gap-3 px-4 sm:px-6 py-2.5 ${it.to ? 'transition-colors duration-100 hover:bg-hover' : ''}`}>
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-medium text-fg">
                                        {it.to
                                            ? <Link to={it.to} className="-outline-offset-2 after:absolute after:inset-0">{it.title}</Link>
                                            : it.title}
                                    </p>
                                    <p className="truncate text-xs text-fg-3">{it.detail}</p>
                                </div>
                                <div className="flex shrink-0 flex-col items-end gap-1">
                                    {it.value && <span className="text-sm font-medium text-fg tabular-nums">{it.value}</span>}
                                    {it.status}
                                </div>
                                {it.action && <div className="relative -mr-2 shrink-0">{it.action}</div>}
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
