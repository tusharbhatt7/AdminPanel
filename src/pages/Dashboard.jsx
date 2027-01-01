import React, { useState, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import { RefreshCw, Star } from 'lucide-react';
import KpiCard from '../components/KpiCard';
import RidesOverviewChart from '../components/RidesOverviewChart';
import RevenuePanel from '../components/RevenuePanel';
import LiveRidesPanel from '../components/LiveRidesPanel';
import BreakdownPanel from '../components/BreakdownPanel';
import ActionRequired from '../components/ActionRequired';
import RecentList from '../components/RecentList';
import { RouteLine } from '../components/RideBits';
import { Banner, Encrypted, LoadError, PageHeader, StatGrid } from '../components/ui';
import { fetchOverview, fetchLiveRides } from '../services/overviewService';
import { PERIODS, periodLabel } from '../lib/periods';
import { statusStyle, statusLabel, formatCurrency, formatAge } from '../lib/rideStatus';
import { normaliseRide } from '../lib/activeRides';
import { looksEncrypted } from '../lib/pii';
import { toneText } from '../lib/tones';

const money = (n) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;

const ratingTone = (rating) => (rating >= 4 ? 'ok' : rating >= 3 ? 'warn' : 'danger');

export default function Dashboard() {
    const { period, setPeriod, currentUser, profile } = useOutletContext();
    const [refreshKey, setRefreshKey] = useState(0);
    const [loaded, setLoaded] = useState(null);
    const [error, setError] = useState(null);
    const [live, setLive] = useState(null);

    // Until the answer on hand is the one that was asked for.
    const wanted = `${period}/${refreshKey}`;
    const loading = loaded?.key !== wanted && !error;
    const model = loaded?.model;

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const data = await fetchOverview(period);
                if (cancelled) return;
                setLoaded({ key: `${period}/${refreshKey}`, model: data, at: new Date() });
                setError(null);
            } catch (e) {
                console.error('Overview failed:', e);
                if (!cancelled) setError(e);
            }
        })();
        return () => { cancelled = true; };
    }, [period, refreshKey]);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            const rides = await fetchLiveRides(6);
            if (!cancelled) setLive(rides);
        })();
        return () => { cancelled = true; };
    }, [refreshKey]);

    const refresh = () => { setError(null); setRefreshKey((n) => n + 1); };

    const k = model?.kpis ?? {};
    const name = profile?.name || currentUser?.displayName || currentUser?.email?.split('@')[0] || 'Admin';
    const window = periodLabel(period);
    const kpi = { loading: loading || !model };

    return (
        <div className="flex flex-col gap-6">
            <PageHeader
                title={`Welcome back, ${name}`} tab="Dashboard"
                actions={(
                    <>
                        <select value={period} onChange={(e) => { setError(null); setPeriod(Number(e.target.value)); }} aria-label="Period" className="field w-auto font-medium">
                            {PERIODS.map((p) => <option key={p.days} value={p.days}>{p.label}</option>)}
                        </select>
                        <button type="button" onClick={refresh} disabled={loading} className="btn btn-default">
                            <RefreshCw className={loading ? 'animate-spin' : ''} /> Refresh
                        </button>
                    </>
                )}
                summary={(
                    <div className="flex flex-col gap-6">
                        <div className="grid items-end gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                            <KpiCard {...kpi} look="headline" label="Ride revenue" kpi={k.revenue} format={money} />
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4 max-sm:[&>:last-child]:col-span-2">
                                <KpiCard {...kpi} look="glass" label="Active rides" kpi={k.activeRides} to="/rides?status=active" note="on the road now" />
                                <KpiCard {...kpi} look="glass" label="Online drivers" kpi={k.onlineDrivers} to="/drivers?preset=online" note={`of ${(k.totalDrivers?.value ?? 0).toLocaleString('en-IN')} drivers`} />
                                <KpiCard {...kpi} look="glass" label="Total rides" kpi={k.totalRides} to="/rides" />
                            </div>
                        </div>
                        <ActionRequired actions={model?.actions ?? []} loading={kpi.loading} />
                    </div>
                )}
            >
                {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                {loaded && `, updated at ${loaded.at.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`}
            </PageHeader>

            <StatGrid>
                <KpiCard {...kpi} label="Completed rides" kpi={k.completedRides} to="/rides?status=completed" />
                <KpiCard {...kpi} label="Cancelled rides" kpi={k.cancelledRides} to="/rides?status=cancelled" upIsGood={false} />
                <KpiCard {...kpi} label="Total customers" kpi={k.totalCustomers} to="/customers" note="new sign-ups" />
                <KpiCard {...kpi} label="Total drivers" kpi={k.totalDrivers} to="/drivers" note="new sign-ups" />
            </StatGrid>
            <p className="-mt-4 px-1 text-xs text-fg-3">
                Totals cover all time. Arrows compare {period === 1 ? 'the last day with the day' : `the last ${period} days with the ${period} days`} before.
            </p>

            {error && <LoadError error={error} what="The overview" />}
            {model?.unread.length > 0 && (
                <Banner tone="warn">
                    <strong>Some figures are incomplete.</strong> These could not be read and count as zero below: {model.unread.join(', ')}.
                </Banner>
            )}

            <div className="grid gap-6 xl:grid-cols-2">
                <RidesOverviewChart days={model?.days} period={window} loading={kpi.loading} />
                <RevenuePanel days={model?.days} period={window} change={k.revenue?.change} loading={kpi.loading} />
            </div>

            <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
                <LiveRidesPanel rides={live ?? []} loading={live === null} />
                <div className="flex min-w-0 flex-col gap-6">
                    <BreakdownPanel
                        title="Driver overview" viewAllTo="/drivers" loading={kpi.loading}
                        items={[
                            { label: 'Total', value: model?.driverBreakdown.total },
                            { label: 'Verified', value: model?.driverBreakdown.verified, tone: 'ok' },
                            { label: 'Pending verification', value: model?.driverBreakdown.pending, tone: 'warn' },
                            { label: 'Online', value: model?.driverBreakdown.online, tone: 'ok' },
                            { label: 'Offline', value: model?.driverBreakdown.offline, tone: 'neutral' },
                            { label: 'Suspended', value: model?.driverBreakdown.suspended, tone: 'danger' },
                        ]}
                    />
                    <BreakdownPanel
                        title="Customer overview" viewAllTo="/customers" loading={kpi.loading}
                        items={[
                            { label: 'Total', value: model?.customerBreakdown.total },
                            { label: 'New today', value: model?.customerBreakdown.newToday, tone: 'ok' },
                            { label: 'This week', value: model?.customerBreakdown.newThisWeek },
                            { label: 'This month', value: model?.customerBreakdown.newThisMonth },
                            { label: 'Active', value: null, unavailable: 'Customer records have no active flag.' },
                            { label: 'Blocked', value: null, unavailable: 'Customer records have no blocked flag.' },
                        ]}
                    />
                </div>
            </div>

            <div className="grid items-start gap-6 lg:grid-cols-2 xl:grid-cols-3">
                <RecentList
                    title="Recent rides" viewAllTo="/rides" loading={kpi.loading} rows={model?.recentRides ?? []}
                    empty="No rides recorded yet."
                    item={(raw) => {
                        const ride = normaliseRide(raw);
                        return {
                            to: `/rides?ride=${ride.id}`,
                            title: <RouteLine ride={ride} />,
                            detail: ride.driverName ?? 'No driver assigned',
                            value: formatCurrency(ride.fare),
                            status: <span className={statusStyle(ride.status)}>{statusLabel(ride.status)}</span>,
                        };
                    }}
                />
                <RecentList
                    title="Recent payments" viewAllTo="/payments" loading={kpi.loading} rows={model?.recentPayments ?? []}
                    empty="No payments recorded yet."
                    item={(p) => ({
                        title: p.userName || p.userEmail || 'Unknown customer',
                        detail: <span className="font-mono">{p.paymentId || p.id}</span>,
                        value: money(p.amount),
                        status: <span className={`pill ${p.status === 'success' ? 'pill-ok' : 'pill-danger'}`}>{statusLabel(p.status)}</span>,
                    })}
                />
                <RecentList
                    title="Recent reviews" viewAllTo="/reviews" loading={kpi.loading} rows={model?.recentReviews ?? []}
                    empty="No reviews submitted yet."
                    item={(r) => ({
                        title: r.driverName || 'Unknown driver',
                        detail: (
                            <span className="flex items-center gap-1.5">
                                {looksEncrypted(r.vehicleNumber) ? <Encrypted /> : r.vehicleNumber && <span className="font-mono">{r.vehicleNumber}</span>}
                                <span>{formatAge(r.timestamp)}</span>
                            </span>
                        ),
                        value: (
                            <span className={`inline-flex items-center gap-1.5 ${toneText(ratingTone(r.rating))}`}>
                                <Star className="size-3.5 fill-current" aria-hidden="true" /> {r.rating} of 5
                            </span>
                        ),
                    })}
                />
            </div>

            <footer className="flex flex-wrap justify-between gap-x-6 gap-y-1 pt-1 text-xs text-fg-3">
                <p>&copy; {new Date().getFullYear()} FirstCabs. All rights reserved.</p>
                <p>Ride. A Better Tomorrow.</p>
            </footer>
        </div>
    );
}
