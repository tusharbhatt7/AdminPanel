import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Lock, ReceiptText, Users, Wallet } from 'lucide-react';
import { useAuth } from '../lib/useAuth';
import { PERMISSIONS } from '../lib/roles';
import { fetchDrivers } from '../services/driverService';
import { fetchAllTransactions, fetchCreditsNeedingReview } from '../services/walletService';
import DriverWalletPanel from '../components/DriverWalletPanel';
import LedgerTable from '../components/LedgerTable';
import WithdrawalsPanel from '../components/WithdrawalsPanel';
import {
    Avatar, DataTable, Drawer, Empty, LoadError, PageHeader, Pager, Private, RowButton, SearchField, SkeletonCards, Tabs,
} from '../components/ui';
import { formatRupees, formatPaise, legLabel, creditStatusMeta } from '../lib/wallet';
import { formatAge, formatCurrency } from '../lib/rideStatus';
import { usePagination } from '../lib/usePagination';

const TABS = [
    { key: 'balances', label: 'Balances' },
    { key: 'ledger', label: 'Ledger' },
    { key: 'review', label: 'Needs review' },
    { key: 'withdrawals', label: 'Withdrawals' },
];

/**
 * Driver wallets.
 *
 * Read-only by design. The only two actions on this page — approving a payout
 * and adjusting a balance — are Cloud Function callables, because each has to
 * write the ledger row and move the balance in one transaction. Nothing here
 * writes walletBalance or a wallet_transactions document directly; see the note
 * at the top of walletService.js for why that matters.
 */
export default function DriverWallets() {
    const { actor, can } = useAuth();
    // The database opens wallet entries and payouts to admins only. Any other
    // role is told so here, because asking would only come back refused.
    const mayMoveMoney = can(PERMISSIONS.WALLETS_WRITE);

    const [params, setParams] = useSearchParams();
    const tab = TABS.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'balances';
    const selectedDriver = params.get('driver');

    const [drivers, setDrivers] = useState(null);
    const [error, setError] = useState(null);
    const [search, setSearch] = useState('');

    useEffect(() => {
        let cancelled = false;
        fetchDrivers()
            .then((list) => { if (!cancelled) setDrivers(list); })
            .catch((e) => { console.error('Drivers failed:', e); if (!cancelled) { setDrivers([]); setError(e); } });
        return () => { cancelled = true; };
    }, []);

    const driverNames = useMemo(
        () => Object.fromEntries((drivers ?? []).map((d) => [d.id, d.name || d.phone || d.id])),
        [drivers],
    );

    const setTab = (key) => setParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', key);
        next.delete('driver');
        return next;
    }, { replace: true });

    const openDriver = (id) => setParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('driver', id);
        return next;
    });

    const closeDriver = () => setParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete('driver');
        return next;
    });

    const totalBalance = useMemo(
        () => (drivers ?? []).reduce((sum, d) => sum + (typeof d.walletBalance === 'number' ? d.walletBalance : 0), 0),
        [drivers],
    );

    return (
        <div className="flex flex-col gap-5">
            <PageHeader
                title="Driver wallets"
                actions={drivers && !error && (
                    <p className="text-sm text-fg-2">
                        <span className="text-lg font-semibold text-fg tabular-nums">{formatRupees(totalBalance)}</span> held for {drivers.length.toLocaleString('en-IN')} drivers
                    </p>
                )}
            >
                Balances, the earnings ledger, payouts, and payments that did not land.
            </PageHeader>

            <Tabs label="Driver wallets" tabs={TABS} value={tab} onChange={setTab} />

            {tab === 'balances' && (error
                ? <LoadError error={error} what="Driver balances" />
                : <BalancesTab drivers={drivers} search={search} setSearch={setSearch} onOpen={openDriver} />)}
            {tab === 'ledger' && (mayMoveMoney
                ? <LedgerTab driverNames={driverNames} onOpen={openDriver} />
                : <AdminsOnly title="The ledger is for admins" />)}
            {tab === 'review' && <ReviewTab driverNames={driverNames} />}
            {tab === 'withdrawals' && (mayMoveMoney
                ? <WithdrawalsPanel canReview actor={actor} driverNames={driverNames} />
                : <AdminsOnly title="Payouts are for admins" />)}

            {selectedDriver && (
                <Drawer
                    size="lg" title={driverNames[selectedDriver] || 'Driver wallet'} onClose={closeDriver}
                    header={(
                        <>
                            <h2 className="truncate text-lg font-semibold text-fg">{driverNames[selectedDriver] || 'Driver wallet'}</h2>
                            <Link to={`/drivers?driver=${selectedDriver}`} className="link inline-flex items-center gap-1 text-sm">View profile <ArrowUpRight className="size-3.5" aria-hidden="true" /></Link>
                        </>
                    )}
                >
                    {/* Keyed by driver: switching driver remounts with clean state rather
                        than briefly rendering the previous driver's balance. */}
                    <DriverWalletPanel
                        key={selectedDriver} driverId={selectedDriver} driverName={driverNames[selectedDriver]}
                        canAdjust={mayMoveMoney} canSeeEntries={mayMoveMoney} actor={actor}
                    />
                </Drawer>
            )}
        </div>
    );
}

const AdminsOnly = ({ title }) => (
    <div className="card">
        <Empty icon={Lock} title={title}>Your role can see driver balances. Ask a superuser if you need more than that.</Empty>
    </div>
);

// ── Balances ─────────────────────────────────────────────────────────────────

const DriverName = ({ driver }) => (
    <div className="flex min-w-0 items-center gap-3">
        <Avatar name={driver.name} />
        <div className="min-w-0">
            <RowButton>{driver.name || 'Unnamed'}</RowButton>
            <p className="truncate text-xs text-fg-3"><Private value={driver.phone} missing="No phone" /></p>
        </div>
    </div>
);

const Balance = ({ driver }) => (
    <span className={`font-semibold tabular-nums ${driver.walletBalance < 0 ? 'text-danger' : 'text-fg'}`}>{formatRupees(driver.walletBalance ?? 0)}</span>
);

const trips = (driver) => (driver.totalTrips ?? 0).toLocaleString('en-IN');

const BALANCE_COLUMNS = [
    { key: 'driver', header: 'Driver', cell: (d) => <DriverName driver={d} /> },
    { key: 'balance', header: 'Balance', num: true, cell: (d) => <Balance driver={d} /> },
    { key: 'total', header: 'Total earned', num: true, cell: (d) => formatRupees(d.totalEarnings ?? 0) },
    { key: 'online', header: 'Online earned', num: true, cell: (d) => formatRupees(d.onlineEarnings ?? 0) },
    { key: 'trips', header: 'Trips', num: true, cell: trips },
];

function BalancesTab({ drivers, search, setSearch, onOpen }) {
    const q = search.trim().toLowerCase();
    const rows = useMemo(() => {
        const list = (drivers ?? []).filter((d) => !q
            || (d.name || '').toLowerCase().includes(q)
            || String(d.phone || '').includes(q)
            || d.id.toLowerCase().includes(q));
        // Largest balances first: that is where an error costs the most and
        // where a payout is most likely to be waiting.
        return list.sort((a, b) => (b.walletBalance || 0) - (a.walletBalance || 0));
    }, [drivers, q]);
    const page = usePagination(rows, { resetKey: q });

    return (
        <section className="card overflow-hidden">
            <div className="border-b border-line p-3 sm:px-4">
                <SearchField value={search} onChange={setSearch} placeholder="Search driver name, phone or ID" className="w-full md:max-w-xs" />
            </div>
            <DataTable
                label="Driver balances" columns={BALANCE_COLUMNS} rows={page.rows} loading={drivers === null} onRowClick={(d) => onOpen(d.id)}
                empty={<Empty icon={Users} title="No drivers found">{q && 'Try a different search.'}</Empty>} footer={<Pager {...page} />}
                card={(d) => (
                    <div className="flex items-start justify-between gap-3">
                        <DriverName driver={d} />
                        <div className="shrink-0 text-right text-sm">
                            <Balance driver={d} />
                            <p className="text-xs text-fg-3">{formatRupees(d.totalEarnings ?? 0)} earned</p>
                            <p className="text-xs text-fg-3">{trips(d)} trips</p>
                        </div>
                    </div>
                )}
            />
        </section>
    );
}

/** One read when the tab opens. */
function useOnce(read, what) {
    const [state, setState] = useState({ rows: null, error: null });
    useEffect(() => {
        let cancelled = false;
        read()
            .then((rows) => { if (!cancelled) setState({ rows, error: null }); })
            .catch((error) => {
                console.error(`${what} failed:`, error);
                if (!cancelled) setState({ rows: null, error });
            });
        return () => { cancelled = true; };
    }, [read, what]);
    return state;
}

// ── Ledger (every driver) ────────────────────────────────────────────────────

const readLedger = () => fetchAllTransactions(50);

function LedgerTab({ driverNames, onOpen }) {
    const { rows, error } = useOnce(readLedger, 'Wallet ledger');
    if (error) return <LoadError error={error} what="The combined ledger" />;

    const driver = (txn) => (txn.driverId ? (
        <button type="button" onClick={() => onOpen(txn.driverId)} className="link text-left text-sm">
            {driverNames[txn.driverId] || `${txn.driverId.slice(0, 10)}…`}
        </button>
    ) : <span className="text-fg-3">Unknown</span>);

    return (
        <section className="card overflow-hidden">
            <LedgerTable
                label="Ledger" txns={rows} driverOf={driver} minWidth="44rem"
                empty={<Empty icon={ReceiptText} title="No wallet entries yet">Entries appear here as online ride payments settle.</Empty>}
                footer={rows?.length === 50 && <p className="border-t border-line px-4 py-3 text-sm text-fg-2">The 50 newest entries. Open a driver for their full history.</p>}
            />
        </section>
    );
}

// ── Needs review ─────────────────────────────────────────────────────────────

function ReviewTab({ driverNames }) {
    const { rows, error } = useOnce(fetchCreditsNeedingReview, 'Review queue');
    if (error) return <LoadError error={error} what="The review queue" />;
    if (!rows) return <SkeletonCards className="h-32" />;
    if (!rows.length) {
        return (
            <div className="card">
                <Empty icon={Wallet} title="Every online payment has settled">Rides appear here only when a payment did not reach a driver’s wallet.</Empty>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-4">
            <p className="text-sm text-fg-2">
                <span className="font-semibold text-fg tabular-nums">{rows.length}</span> {rows.length === 1 ? 'ride' : 'rides'} where an online payment did not reach the driver.
                Duplicates are already filtered out, so each one needs a person.
            </p>
            {rows.map((ride) => <ReviewCard key={ride.id} ride={ride} driver={driverNames[ride.assignedDriverId] || ride.assignedDriverId} />)}
        </div>
    );
}

const ReviewCard = ({ ride, driver }) => (
    <section className="card overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-3 p-4 sm:px-5">
            <div className="min-w-0">
                <h2 className="font-semibold text-fg">{ride.pickupAddress || 'Pickup not recorded'}</h2>
                <p className="text-sm text-fg-2">to {ride.destinationAddress || 'destination not recorded'}</p>
                <p className="mt-1.5 text-sm text-fg-2">{driver || 'No driver'}, {formatCurrency(ride.fare)}, {formatAge(ride.requestTime)}</p>
            </div>
            <Link to={`/rides?ride=${ride.id}`} className="btn btn-default btn-sm">Open ride <ArrowUpRight /></Link>
        </div>
        <ul className="divide-y divide-line border-t border-line">
            {ride.brokenLegs.map((entry) => {
                const meta = creditStatusMeta(entry.status);
                // Only shown when it differs: on a mismatch the gap is the whole point.
                const expected = typeof entry.expectedPaise === 'number' && entry.expectedPaise !== entry.amountPaise;
                return (
                    <li key={entry.leg} className="grid gap-x-6 gap-y-2 px-4 py-3.5 sm:px-5 md:grid-cols-[minmax(0,1fr)_auto]">
                        <div className="min-w-0">
                            <p className="flex flex-wrap gap-2">
                                <span className={`pill pill-${meta.tone}`}>{meta.label}</span>
                                {legLabel(entry.leg) && <span className="pill pill-tag pill-neutral">{legLabel(entry.leg)}</span>}
                            </p>
                            <p className="mt-1.5 max-w-[70ch] text-sm text-fg-2">{meta.blurb}{entry.reason && ` Reported reason: ${entry.reason}.`}</p>
                        </div>
                        <div className="text-sm md:text-right">
                            {typeof entry.amountPaise === 'number' && <p className="font-semibold text-fg tabular-nums">{formatPaise(entry.amountPaise)}</p>}
                            {expected && <p className="text-warn tabular-nums">Expected {formatPaise(entry.expectedPaise)}</p>}
                            {entry.paymentId && <p className="font-mono text-xs break-all text-fg-3">{entry.paymentId}</p>}
                        </div>
                    </li>
                );
            })}
        </ul>
    </section>
);
