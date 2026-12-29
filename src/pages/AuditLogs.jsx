import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { Lock, ShieldCheck } from 'lucide-react';
import { fetchAuditLogs, AUDIT_ACTIONS, ACTION_LABELS } from '../services/auditService';
import { Banner, DataTable, Empty, PageHeader, SearchField, Spinner } from '../components/ui';
import { ROLE_LABELS } from '../lib/roles';
import { formatDateTime, formatAge, toDate } from '../lib/rideStatus';

const toneOf = (action, status) => {
    if (status === 'failure') return 'pill-danger';
    if (action.startsWith('user.') || action === AUDIT_ACTIONS.PASSWORD_CHANGED) return 'pill-warn';
    if (action === AUDIT_ACTIONS.LOGIN || action === AUDIT_ACTIONS.LOGOUT) return 'pill-info';
    return 'pill-neutral';
};

const Action = ({ log }) => {
    const label = ACTION_LABELS[log.action] || log.action;
    const failed = log.status === 'failure' && !/fail/i.test(label);
    return <span className={`pill ${toneOf(log.action, log.status)}`}>{label}{failed && ', failed'}</span>;
};

const When = ({ log }) => (
    <>
        <p className="whitespace-nowrap">{formatDateTime(log.at)}</p>
        <p className="text-xs text-fg-3">{toDate(log.at) ? formatAge(log.at) : 'Pending'}</p>
    </>
);

const Actor = ({ log }) => (
    <>
        <p className="break-words">{log.actorEmail || <span className="text-fg-3">Not signed in</span>}</p>
        {log.actorRole && <p className="text-xs text-fg-3">{ROLE_LABELS[log.actorRole] || log.actorRole}</p>}
    </>
);

const Target = ({ log }) => (
    <>
        <p className="break-words">{log.targetLabel || <span className="text-fg-3">None</span>}</p>
        {log.targetType && <p className="text-xs text-fg-3">{String(log.targetType).replace(/_/g, ' ')}</p>}
    </>
);

const detailsOf = (log) => Object.entries(log.metadata ?? {})
    .map(([key, value]) => `${key}: ${typeof value === 'object' ? JSON.stringify(value) : value}`).join(', ');

const Details = ({ log, className = '' }) => {
    const text = detailsOf(log);
    return text
        ? <p title={text} className={`font-mono text-xs break-all text-fg-2 ${className}`}>{text}</p>
        : <span className="text-fg-3">None</span>;
};

const COLUMNS = [
    { key: 'when', header: 'When', cell: (l) => <When log={l} /> },
    { key: 'actor', header: 'Who', cell: (l) => <Actor log={l} /> },
    { key: 'action', header: 'Action', cell: (l) => <Action log={l} /> },
    { key: 'target', header: 'Target', cell: (l) => <Target log={l} /> },
    { key: 'details', header: 'Details', width: '28%', cell: (l) => <Details log={l} className="line-clamp-2" /> },
];

export default function AuditLogs() {
    const [state, setState] = useState({ status: 'loading', logs: [], lastDoc: null, hasMore: false });
    const [actionFilter, setActionFilter] = useState('');
    const [search, setSearch] = useState('');
    const [loadingMore, setLoadingMore] = useState(false);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            const page = await fetchAuditLogs({ action: actionFilter || null }).catch((error) => {
                console.error('Audit read failed:', error);
                return { error };
            });
            if (cancelled) return;
            setState(page.error
                ? { status: 'error', logs: [], lastDoc: null, hasMore: false, error: page.error }
                : { status: 'ok', ...page });
        })();
        return () => { cancelled = true; };
    }, [actionFilter]);

    const loadMore = async () => {
        setLoadingMore(true);
        try {
            const page = await fetchAuditLogs({ action: actionFilter || null, lastDoc: state.lastDoc });
            setState((prev) => ({ ...prev, logs: [...prev.logs, ...page.logs], lastDoc: page.lastDoc, hasMore: page.hasMore }));
        } catch (error) {
            console.error('Older audit entries failed:', error);
            toast.error('Older entries could not be loaded.');
        } finally {
            setLoadingMore(false);
        }
    };

    // Free-text narrowing happens over the loaded page; the action dropdown is
    // the indexed filter that goes to Firestore.
    const rows = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return state.logs;
        return state.logs.filter((l) => [
            l.actorEmail, l.action, l.targetLabel, l.targetId, l.targetType, l.status,
            JSON.stringify(l.metadata || {}),
        ].some((f) => f && String(f).toLowerCase().includes(q)));
    }, [state.logs, search]);

    const needsIndex = state.error?.code === 'failed-precondition';
    const denied = state.error?.code === 'permission-denied';

    return (
        <div className="flex flex-col gap-5">
            <PageHeader title="Audit log">Who did what, and when. Entries cannot be edited or deleted by anyone, including superusers.</PageHeader>

            {state.status === 'error' && (
                <Banner
                    tone="danger"
                    title={needsIndex ? 'This filter needs a Firestore index'
                        : denied ? 'Your role cannot read the audit log'
                            : 'The audit log could not be loaded'}
                >
                    {needsIndex
                        ? 'The composite index is still building, which takes a few minutes. Reload once it is ready.'
                        : denied
                            ? 'Only admins and superusers may read audit records.'
                            : state.error?.message}
                </Banner>
            )}

            <section className="card overflow-hidden">
                <div className="flex flex-wrap items-center gap-2.5 border-b border-line p-3 sm:px-4">
                    <SearchField value={search} onChange={setSearch} placeholder="Search person, target or details" className="w-full md:max-w-xs" />
                    <select
                        value={actionFilter} onChange={(e) => setActionFilter(e.target.value)}
                        aria-label="Filter by action" className="field w-auto max-md:w-full"
                    >
                        <option value="">All actions</option>
                        {Object.values(AUDIT_ACTIONS).map((a) => (
                            <option key={a} value={a}>{ACTION_LABELS[a] || a}</option>
                        ))}
                    </select>
                    {state.status === 'ok' && (
                        <p className="ml-auto text-sm text-fg-2 max-md:w-full"><span className="font-semibold text-fg tabular-nums">{rows.length}</span> shown</p>
                    )}
                </div>

                {state.status !== 'error' && (
                    <DataTable
                        label="Audit log" columns={COLUMNS} rows={rows} loading={state.status === 'loading'} minWidth="44rem"
                        empty={<Empty icon={Lock} title={search || actionFilter ? 'Nothing matches this filter' : 'No activity recorded yet'} />}
                        card={(l) => (
                            <div className="flex flex-col gap-2.5 text-sm">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0"><Actor log={l} /></div>
                                    <p className="shrink-0 text-xs text-fg-3">{formatDateTime(l.at)}</p>
                                </div>
                                <div><Action log={l} /></div>
                                {l.targetLabel && <div><p className="label">Target</p><Target log={l} /></div>}
                                {detailsOf(l) && <Details log={l} />}
                            </div>
                        )}
                        footer={state.hasMore && (
                            <div className="flex justify-center border-t border-line p-3">
                                <button type="button" onClick={loadMore} disabled={loadingMore} className="btn btn-default">
                                    {loadingMore && <Spinner />}{loadingMore ? 'Loading' : 'Load older entries'}
                                </button>
                            </div>
                        )}
                    />
                )}
            </section>

            <Banner tone="neutral" icon={ShieldCheck}>
                Security rules allow creates only and deny every update and delete, so this log is append-only. The panel
                writes the entries itself: the rules can pin each one to the signed-in account and reject a forged one,
                but cannot force a write to happen. Mirroring these actions in a Cloud Function would close that gap.
            </Banner>
        </div>
    );
}
