import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Lock, ReceiptText, SlidersHorizontal } from 'lucide-react';
import { listenDriverBalance, listenDriverTransactions, adjustWallet } from '../services/walletService';
import { recordAudit, AUDIT_ACTIONS } from '../services/auditService';
import LedgerTable from './LedgerTable';
import { Banner, Dialog, Empty, Field, LoadError, Segmented, Spinner, Stat, StatGrid } from './ui';
import { formatPaise, formatRupees } from '../lib/wallet';
import { toDate } from '../lib/rideStatus';

// How long a freshly written ledger row is allowed to disagree with the driver
// document before the mismatch is treated as real rather than in-flight.
const SETTLE_GRACE_MS = 20_000;

/**
 * One driver's balance and ledger, live.
 *
 * The balance tile and the ledger are two listeners on the same money, so they
 * can briefly disagree while a credit lands. That is the honest view: the
 * balance on the driver document is what the driver's app shows, and the
 * ledger is how it got there. If they stop agreeing for more than a moment,
 * that is a real problem worth seeing rather than one worth smoothing over.
 */
export default function DriverWalletPanel({ driverId, driverName, canAdjust = false, canSeeEntries = false, actor = null }) {
    const [balance, setBalance] = useState(null);
    const [txns, setTxns] = useState(null);
    const [balanceError, setBalanceError] = useState(null);
    const [entriesError, setEntriesError] = useState(null);
    const [adjusting, setAdjusting] = useState(false);

    // A clock in state rather than Date.now() inside the memo below. Reading
    // the real clock during render is impure, and worse here it would be read
    // only when `txns` changed — so a row that was still settling would stay
    // excused forever and a genuine mismatch would never surface. Starting at
    // 0 means the first render excuses everything, which is the safe default:
    // no false alarm before the first tick.
    const [now, setNow] = useState(0);
    useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), 5000);
        return () => clearInterval(id);
    }, []);

    // No state reset here: the call site keys this component by driverId, so a
    // different driver remounts it with fresh state. Resetting inside the
    // effect instead would render once with the previous driver's balance
    // before clearing it — a real wrong-number flash on a money screen.
    useEffect(() => {
        if (!driverId) return undefined;

        const stopBalance = listenDriverBalance(driverId, setBalance, setBalanceError);
        const stopTxns = canSeeEntries ? listenDriverTransactions(driverId, setTxns, setEntriesError) : null;
        return () => { stopBalance(); stopTxns?.(); };
    }, [driverId, canSeeEntries]);

    // What the ledger says the balance should be. Shown only when it disagrees
    // with the driver document — a mismatch means a balance moved without a
    // row, which is exactly what writing balances from the panel would cause.
    //
    // The balance and the ledger are two separate listeners, so during a credit
    // one arrives a moment before the other and they legitimately disagree.
    // A row younger than SETTLE_GRACE_MS is treated as still settling, or every
    // completed ride would flash an alarming banner at whoever is watching.
    const ledgerTip = useMemo(() => {
        const newest = txns?.[0];
        if (typeof newest?.balanceAfterPaise !== 'number') return null;
        const writtenAt = toDate(newest.createdAt)?.getTime() ?? 0;
        if (now - writtenAt < SETTLE_GRACE_MS) return null;
        return newest.balanceAfterPaise;
    }, [txns, now]);

    const walletPaise = typeof balance?.walletBalance === 'number' ? Math.round(balance.walletBalance * 100) : null;
    const drift = ledgerTip !== null && walletPaise !== null && ledgerTip !== walletPaise;

    if (!driverId) return null;

    const loading = !balance && !balanceError;
    const money = (amount) => (balance ? formatRupees(amount) : 'Not available');

    return (
        <>
            {balanceError && <LoadError error={balanceError} what="The balance" />}
            <StatGrid className="shrink-0">
                <Stat label="Balance" loading={loading} value={money(balance?.walletBalance ?? 0)} />
                <Stat label="Total earned" loading={loading} value={money(balance?.totalEarnings ?? 0)} />
                <Stat label="Online earned" loading={loading} value={money(balance?.onlineEarnings ?? 0)} />
                <Stat label="Trips" loading={loading} value={balance ? (balance.totalTrips ?? 0).toLocaleString('en-IN') : 'Not available'} />
            </StatGrid>

            {drift && (
                <Banner tone="warn" title="The balance and the ledger disagree">
                    The wallet shows <strong>{formatPaise(walletPaise)}</strong> but the newest ledger row ends at <strong>{formatPaise(ledgerTip)}</strong>.
                    A balance has moved without a matching entry, so the ledger can no longer explain this driver’s money.
                </Banner>
            )}

            <section className="card shrink-0 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
                    <h3 className="card-title">Wallet history</h3>
                    {canAdjust && (
                        <button type="button" className="btn btn-default btn-sm" onClick={() => setAdjusting(true)}><SlidersHorizontal /> Adjust balance</button>
                    )}
                </div>
                {!canSeeEntries ? (
                    <Empty icon={Lock} title="Wallet entries are for admins">Your role can see the balance, but not the entries behind it.</Empty>
                ) : entriesError ? (
                    <div className="p-4"><LoadError error={entriesError} what="The wallet history" /></div>
                ) : (
                    <LedgerTable
                        label="Wallet history" txns={txns} skeletonRows={3} minWidth="36rem"
                        empty={<Empty icon={ReceiptText} title="No wallet entries yet" />}
                    />
                )}
            </section>

            {adjusting && (
                <AdjustDialog driverId={driverId} driverName={driverName} actor={actor} onClose={() => setAdjusting(false)} />
            )}
        </>
    );
}

/**
 * Manual correction. The amount is typed in rupees because that is what the
 * driver and the operator are both looking at, and converted to integer paise
 * at the boundary — the callable takes paise, and parsing "12.34" to 1234 once
 * here is safer than letting a float travel.
 */
function AdjustDialog({ driverId, driverName, actor, onClose }) {
    const [amount, setAmount] = useState('');
    const [direction, setDirection] = useState('credit');
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);

    const amountPaise = Math.round(Number(amount) * 100);
    const valid = Number.isFinite(amountPaise) && amountPaise > 0 && reason.trim().length >= 4;

    const submit = async (e) => {
        e.preventDefault();
        if (!valid || busy) return;
        setBusy(true);
        try {
            await adjustWallet({ driverId, amountPaise, direction, reason: reason.trim() });
            // The function writes its own ledger row; this records who in the
            // panel asked for it, which the ledger row alone does not say.
            await recordAudit({
                actor,
                action: AUDIT_ACTIONS.WALLET_ADJUSTED,
                targetType: 'driver',
                targetId: driverId,
                targetLabel: driverName || driverId,
                metadata: { amountPaise, direction, reason: reason.trim() },
            });
            toast.success(`Wallet ${direction === 'credit' ? 'credited' : 'debited'} ${formatPaise(amountPaise)}`);
            onClose();
        } catch (error) {
            console.error('adminAdjustWallet failed:', error);
            toast.error(error?.message || 'Adjustment failed.');
            await recordAudit({
                actor,
                action: AUDIT_ACTIONS.WALLET_ADJUSTED,
                targetType: 'driver',
                targetId: driverId,
                targetLabel: driverName || driverId,
                status: 'failure',
                metadata: { amountPaise, direction, error: error?.code || String(error?.message || error) },
            });
        } finally {
            setBusy(false);
        }
    };

    const verb = direction === 'credit' ? 'Credit' : 'Debit';

    return (
        <Dialog
            title="Adjust wallet" onClose={busy ? undefined : onClose} onSubmit={submit}
            description={<><strong>{driverName || driverId}</strong>. This writes a ledger entry and moves the balance together. Only a second adjustment can undo it.</>}
            footer={(
                <>
                    <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
                    <button type="submit" className="btn btn-primary" disabled={!valid || busy}>
                        {busy && <Spinner />}{busy ? 'Applying…' : `${verb} ${amountPaise > 0 ? formatPaise(amountPaise) : ''}`}
                    </button>
                </>
            )}
        >
            <Segmented
                label="Direction" value={direction} onChange={setDirection} disabled={busy}
                options={[{ value: 'credit', label: 'Credit' }, { value: 'debit', label: 'Debit' }]}
            />
            <Field label="Amount in rupees" htmlFor="adjust-amount" required>
                <input
                    id="adjust-amount" type="number" min="0.01" step="0.01" inputMode="decimal" value={amount}
                    onChange={(e) => setAmount(e.target.value)} className="field" placeholder="0.00" required
                />
            </Field>
            <Field label="Reason" htmlFor="adjust-reason" hint="Stored on the ledger row and in the audit log. At least 4 characters." required>
                <textarea
                    id="adjust-reason" value={reason} onChange={(e) => setReason(e.target.value)} aria-describedby="adjust-reason-note"
                    className="field" rows={3} required
                />
            </Field>
        </Dialog>
    );
}
