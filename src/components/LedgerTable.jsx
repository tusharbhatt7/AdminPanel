import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { DataTable } from './ui';
import { formatPaise, formatSignedPaise, txnTypeLabel, legLabel, sourceLabel, directionTone } from '../lib/wallet';
import { toneText } from '../lib/tones';
import { shortRideId } from '../lib/activeRides';
import { formatAge, formatDateTime } from '../lib/rideStatus';

const Amount = ({ txn }) => {
    const Arrow = txn.direction === 'debit' ? ArrowUpRight : ArrowDownLeft;
    return (
        <span className={`inline-flex items-center gap-1 font-medium tabular-nums ${toneText(directionTone(txn.direction))}`}>
            <Arrow className="size-3.5" aria-hidden="true" />{formatSignedPaise(txn.amountPaise, txn.direction)}
        </span>
    );
};

const Entry = ({ txn }) => {
    const detail = txn.description || sourceLabel(txn.source) || txn.status;
    return (
        <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {txnTypeLabel(txn.type)}
                {legLabel(txn.leg) && <span className="pill pill-tag pill-neutral">{legLabel(txn.leg)}</span>}
            </p>
            {detail && <p className="text-xs text-fg-3">{detail}</p>}
        </div>
    );
};

const Reference = ({ txn }) => (
    <div className="min-w-0">
        {txn.rideId
            ? <Link to={`/rides?ride=${txn.rideId}`} title={txn.rideId} className="link font-mono text-xs">{shortRideId(txn.rideId)}</Link>
            : !txn.paymentId && <span className="text-fg-3">None</span>}
        {txn.paymentId && <p className="font-mono text-xs break-all text-fg-3">{txn.paymentId}</p>}
    </div>
);

const When = ({ txn }) => (
    <span className="whitespace-nowrap text-fg-2" title={formatDateTime(txn.createdAt)}>{formatAge(txn.createdAt)}</span>
);

const COLUMNS = [
    { key: 'type', header: 'Entry', cell: (t) => <Entry txn={t} /> },
    { key: 'amount', header: 'Amount', num: true, cell: (t) => <Amount txn={t} /> },
    { key: 'after', header: 'Balance after', num: true, cell: (t) => formatPaise(t.balanceAfterPaise) },
    { key: 'reference', header: 'Reference', cell: (t) => <Reference txn={t} /> },
    { key: 'when', header: 'When', cell: (t) => <When txn={t} /> },
];

const EntryCard = ({ txn, children }) => (
    <div className="flex items-start justify-between gap-4 text-sm">
        <div className="flex min-w-0 flex-col gap-1.5">{children}<Entry txn={txn} /><Reference txn={txn} /></div>
        <div className="shrink-0 text-right">
            <Amount txn={txn} />
            <p className="text-xs text-fg-3">{formatPaise(txn.balanceAfterPaise)} after</p>
            <p className="mt-1.5 text-xs"><When txn={txn} /></p>
        </div>
    </div>
);

/**
 * Wallet entries, newest first. `txns` is null while they load. Pass `driverOf`
 * when the rows belong to more than one driver, to say whose each one is.
 */
export default function LedgerTable({ txns, driverOf, label, ...table }) {
    return (
        <DataTable
            label={label} columns={driverOf ? [{ key: 'driver', header: 'Driver', cell: driverOf }, ...COLUMNS] : COLUMNS}
            rows={txns ?? []} rowKey={(t) => `${t.driverId}-${t.id}`} loading={!txns}
            card={(txn) => <EntryCard txn={txn}>{driverOf?.(txn)}</EntryCard>} {...table}
        />
    );
}
