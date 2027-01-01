import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Wallet } from 'lucide-react';
import CallButton from '../components/CallButton';
import RideAccessControl from '../components/RideAccessControl';
import { DataTable, DateCell, Empty, Fact, LoadError, PageHeader, SkeletonCards, Tabs } from '../components/ui';
import { useLiveDriver } from '../lib/useLiveDriver';
import { useNow } from '../lib/useNow';
import { formatRupees } from '../lib/wallet';
import { formatAge, formatDateTime } from '../lib/rideStatus';
import { listenLowBalance, listenResolvedLowBalance } from '../services/settingsService';

export default function LowBalance() {
    const [tab, setTab] = useState('low');
    return (
        <div className="flex flex-col gap-6">
            <PageHeader title="Low balance">Drivers whose wallet is below the threshold. A recharge clears them automatically.</PageHeader>
            <Tabs label="Alerts" value={tab} onChange={setTab} tabs={[{ key: 'low', label: 'Low now' }, { key: 'resolved', label: 'Recharged' }]} />
            <AlertList key={tab} low={tab === 'low'} />
        </div>
    );
}

const RESOLVED_COLUMNS = [
    { key: 'driver', header: 'Driver', cell: (a) => <Link className="link" to={`/drivers?driver=${a.id}`}>{a.driverName || a.id}</Link> },
    { key: 'balance', header: 'Balance', num: true, cell: (a) => formatRupees(a.balance) },
    { key: 'since', header: 'Low since', cell: (a) => <DateCell value={a.since} /> },
    { key: 'resolved', header: 'Recharged', cell: (a) => <DateCell value={a.resolvedAt} /> },
];

function AlertList({ low }) {
    const [rows, setRows] = useState(null);
    const [error, setError] = useState(null);
    useNow();
    useEffect(() => (low ? listenLowBalance : listenResolvedLowBalance)(setRows, setError), [low]);

    if (error) return <LoadError what="Low balance alerts" error={error} />;
    if (!rows) return <SkeletonCards className="h-40" />;
    if (!rows.length) return <div className="card"><Empty icon={Wallet} title={low ? 'No drivers are below the threshold' : 'No recharged drivers yet'} /></div>;
    if (low) return <div className="grid gap-4 xl:grid-cols-2">{rows.map((a) => <LowCard key={a.id} alert={a} />)}</div>;

    return (
        <section className="card overflow-hidden">
            <DataTable label="Recharged drivers" columns={RESOLVED_COLUMNS} rows={rows} minWidth="36rem" />
        </section>
    );
}

function LowCard({ alert }) {
    const { driver, loading } = useLiveDriver(alert.id);
    const blocked = alert.ridesBlocked === true;
    return (
        <section className="card flex flex-col gap-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-lg font-semibold text-fg">
                        <Link to={`/drivers?driver=${alert.id}`} className="underline-offset-2 hover:underline">{alert.driverName || driver?.name || alert.id}</Link>
                    </h2>
                    <span className={`pill mt-1 ${blocked ? 'pill-danger' : 'pill-neutral'}`}>{blocked ? 'Rides blocked' : 'Still getting rides'}</span>
                </div>
                <CallButton who="driver" phone={driver?.phone} loading={loading} />
            </div>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <Fact label="Balance"><span className={`font-semibold ${alert.balance < 0 ? 'text-danger' : ''}`}>{formatRupees(alert.balance)}</span></Fact>
                <Fact label="Threshold" value={formatRupees(alert.threshold)} />
                <Fact label="Low since" value={`${formatDateTime(alert.since)} (${formatAge(alert.since)})`} className="max-sm:col-span-2" />
            </dl>
            <div className="border-t border-line pt-4">
                <p className="field-label">Ride access</p>
                <RideAccessControl driver={driver} />
            </div>
        </section>
    );
}
