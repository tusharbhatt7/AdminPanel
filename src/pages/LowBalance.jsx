import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Wallet } from 'lucide-react';
import CallButton from '../components/CallButton';
import RideAccessControl from '../components/RideAccessControl';
import { PageHeader, Tabs, LoadError, Empty, Loading, Detail } from '../components/CaseBits';
import { useLiveDriver } from '../lib/useLiveDriver';
import { useNow } from '../lib/useNow';
import { formatRupees } from '../lib/wallet';
import { formatAge, formatDateTime } from '../lib/rideStatus';
import { listenLowBalance, listenResolvedLowBalance } from '../services/settingsService';

export default function LowBalance() {
    const [tab, setTab] = useState('low');
    return (
        <div className="flex flex-col gap-4">
            <PageHeader title="Low Balance Drivers">Drivers whose wallet is below the threshold. A recharge clears them automatically.</PageHeader>
            <Tabs value={tab} onChange={setTab} tabs={[{ key: 'low', label: 'Low now' }, { key: 'resolved', label: 'Recharged' }]} />
            <AlertList key={tab} low={tab === 'low'} />
        </div>
    );
}

function AlertList({ low }) {
    const [rows, setRows] = useState(null);
    const [error, setError] = useState(null);
    useNow();
    useEffect(() => (low ? listenLowBalance : listenResolvedLowBalance)(setRows, setError), [low]);

    if (error) return <LoadError what="Low balance alerts" error={error} />;
    if (!rows) return <Loading />;
    if (!rows.length) return <Empty icon={Wallet}>{low ? 'No drivers are below the threshold.' : 'No resolved alerts yet.'}</Empty>;
    if (low) return rows.map((a) => <LowCard key={a.id} alert={a} />);

    return (
        <div className="overflow-x-auto panel-flush">
            <table className="tbl">
                <thead><tr><th>Driver</th><th>Balance</th><th>Low since</th><th>Resolved</th></tr></thead>
                <tbody>
                    {rows.map((a) => (
                        <tr key={a.id}>
                            <td><Link className="text-link hover:underline" to={`/drivers?driver=${a.id}`}>{a.driverName || a.id}</Link></td>
                            <td className="font-mono">{formatRupees(a.balance)}</td>
                            <td>{formatDateTime(a.since)}</td>
                            <td>{formatDateTime(a.resolvedAt)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function LowCard({ alert }) {
    const { driver, loading } = useLiveDriver(alert.id);
    return (
        <section className="flex flex-col gap-4 p-4 border rounded-xl bg-surface border-line lift">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <Link to={`/drivers?driver=${alert.id}`} className="text-[16px] font-bold text-fg hover:underline">{alert.driverName || driver?.name || alert.id}</Link>
                    <p className="mt-1">
                        <span className={`pill ${alert.ridesBlocked === true ? 'pill-danger' : 'pill-neutral'}`}>{alert.ridesBlocked === true ? 'Rides blocked' : 'Still getting rides'}</span>
                    </p>
                </div>
                <CallButton who="driver" phone={driver?.phone} loading={loading} />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Detail label="Balance" value={formatRupees(alert.balance)} mono />
                <Detail label="Threshold" value={formatRupees(alert.threshold)} mono />
                <Detail label="Low since" value={`${formatDateTime(alert.since)} (${formatAge(alert.since)})`} />
            </div>
            <div>
                <p className="field-label">Ride access</p>
                <RideAccessControl driver={driver} />
            </div>
        </section>
    );
}
