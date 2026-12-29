import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Banknote, Check, X } from 'lucide-react';
import {
    listenWithdrawalRequests, fetchBankAccount,
    approveWithdrawal, rejectWithdrawal,
} from '../services/walletService';
import { recordAudit, AUDIT_ACTIONS } from '../services/auditService';
import { Banner, Empty, Fact, Field, LoadError, Segmented, SkeletonCards, Spinner } from './ui';
import { formatPaise, toPaise, withdrawalStatusMeta, payoutDestination, maskAccount } from '../lib/wallet';
import { formatDateTime, formatAge } from '../lib/rideStatus';

const FILTERS = [
    { value: 'pending', label: 'Pending' },
    { value: null, label: 'All' },
];

const WAITING = { rows: null, error: null };

/**
 * The payout queue.
 *
 * The order of operations matters and the UI enforces it: the bank transfer
 * happens outside this panel first, and approval records its UTR. Approving
 * without one would leave the ledger asserting a payout that nobody can trace,
 * so the reference is required rather than optional.
 *
 * Rejecting returns the held amount to the driver's wallet — the callable does
 * that server-side, in the same transaction as the status change.
 */
export default function WithdrawalsPanel({ canReview = false, actor = null, driverNames = {} }) {
    const [filter, setFilter] = useState('pending');
    const [loaded, setLoaded] = useState({ filter: undefined, ...WAITING });
    const [accounts, setAccounts] = useState({});
    const [acting, setActing] = useState(null);

    // Rows remember which filter they answer, so switching never shows one
    // list under the other's name.
    const { rows, error } = loaded.filter === filter ? loaded : WAITING;

    useEffect(() => listenWithdrawalRequests(
        (next) => setLoaded({ filter, rows: next, error: null }),
        (e) => setLoaded({ filter, rows: [], error: e }),
        { status: filter },
    ), [filter]);

    // Payout destinations are a second collection. Fetched once per account id
    // as rows arrive, and cached — the pending queue is usually the same few
    // drivers and refetching on every snapshot would be a read per tick.
    useEffect(() => {
        if (!rows?.length) return undefined;
        const missing = [...new Set(rows.map((r) => r.bankAccountId).filter((id) => id && !(id in accounts)))];
        if (!missing.length) return undefined;

        let cancelled = false;
        (async () => {
            const fetched = await Promise.all(
                missing.map(async (id) => [id, await fetchBankAccount(id).catch(() => null)]),
            );
            if (!cancelled) setAccounts((prev) => ({ ...prev, ...Object.fromEntries(fetched) }));
        })();
        return () => { cancelled = true; };
    }, [rows, accounts]);

    const pendingTotal = useMemo(
        () => (rows ?? []).filter((r) => r.status === 'pending')
            .reduce((sum, r) => sum + (toPaise(r.amountPaise, r.amount) ?? 0), 0),
        [rows],
    );

    /** Resolves to whether it went through, so a typed UTR survives a failure. */
    const act = useCallback(async (request, action, value) => {
        setActing(request.id);
        const amountPaise = toPaise(request.amountPaise, request.amount);
        try {
            if (action === 'approve') await approveWithdrawal(request.id, value);
            else await rejectWithdrawal(request.id, value);

            await recordAudit({
                actor,
                action: action === 'approve' ? AUDIT_ACTIONS.WITHDRAWAL_APPROVED : AUDIT_ACTIONS.WITHDRAWAL_REJECTED,
                targetType: 'withdrawal_request',
                targetId: request.id,
                targetLabel: driverNames[request.userId] || request.userId,
                metadata: action === 'approve'
                    ? { amountPaise, payoutReference: value }
                    : { amountPaise, reason: value },
            });

            toast.success(action === 'approve'
                ? `Approved ${formatPaise(amountPaise)}`
                : 'Rejected. The amount is back in the driver’s wallet.');
            return true;
        } catch (e) {
            console.error('reviewWithdrawal failed:', e);
            toast.error(e?.message || 'The action failed.');
            return false;
        } finally {
            setActing(null);
        }
    }, [actor, driverNames]);

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Segmented label="Show" options={FILTERS} value={filter} onChange={setFilter} className="w-44" />
                {pendingTotal > 0 && (
                    <p className="text-sm text-fg-2">Waiting to be paid: <span className="font-semibold text-fg tabular-nums">{formatPaise(pendingTotal)}</span></p>
                )}
            </div>

            {!canReview && (
                <Banner tone="neutral">Your role can see this queue. Approving or rejecting a payout needs an admin.</Banner>
            )}
            {error && <LoadError error={error} what="The withdrawal queue" />}

            {rows === null ? <SkeletonCards className="h-36" />
                : rows.length === 0 ? (
                    !error && <div className="card"><Empty icon={Banknote} title={filter === 'pending' ? 'No payouts waiting' : 'No withdrawal requests yet'} /></div>
                ) : rows.map((r) => (
                    <WithdrawalCard
                        key={r.id}
                        request={r}
                        account={accounts[r.bankAccountId]}
                        loadingAccount={!!r.bankAccountId && !(r.bankAccountId in accounts)}
                        driverName={driverNames[r.userId]}
                        canReview={canReview}
                        busy={acting === r.id}
                        onAct={act}
                    />
                ))}
        </div>
    );
}

/** Where the money goes. A UPI request has no account number at all, so it shows a UPI ID instead of two blank bank fields. */
function Destination({ account, loading, hasAccount }) {
    if (!account) {
        return (
            <p className="text-sm text-fg-2">
                {loading ? 'Loading payout details…' : hasAccount ? 'The payout details could not be read.' : 'This request has no payout destination.'}
            </p>
        );
    }
    const destination = payoutDestination(account);
    return (
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {destination.isUpi
                ? <Fact label="UPI ID" value={destination.upiId} mono keep className="max-sm:col-span-2" />
                : (
                    <>
                        <Fact label="Bank" value={destination.bankName} keep />
                        <Fact label="Account" value={maskAccount(destination.accountNumber)} mono keep />
                        <Fact label="IFSC" value={destination.ifsc} mono keep />
                    </>
                )}
            <Fact label="Name" value={destination.holder} keep />
        </dl>
    );
}

function WithdrawalCard({ request, account, loadingAccount, driverName, canReview, busy, onAct }) {
    const [mode, setMode] = useState(null); // 'approve' | 'reject'
    const [value, setValue] = useState('');

    const status = withdrawalStatusMeta(request.status);
    const approving = mode === 'approve';
    // A UTR and a rejection reason are both free text; four characters is the
    // bar for either, enough to reject an accidental keypress.
    const valid = value.trim().length >= 4;

    const start = (next) => { setMode(next); setValue(''); };
    const submit = async (e) => {
        e.preventDefault();
        if (!valid || busy) return;
        if (await onAct(request, mode, value.trim())) start(null);
    };

    return (
        <section className="card overflow-hidden">
            <div className="flex flex-col gap-4 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <h2 className="text-lg font-semibold text-fg">
                                <Link to={`/wallets?tab=withdrawals&driver=${request.userId}`} className="underline-offset-2 hover:underline">{driverName || request.userId}</Link>
                            </h2>
                            <span className={`pill pill-${status.tone}`}>{status.label}</span>
                        </div>
                        <p className="text-sm text-fg-2" title={formatDateTime(request.requestedAt)}>Requested {formatAge(request.requestedAt)}</p>
                    </div>
                    <p className="text-xl font-semibold text-fg tabular-nums">{formatPaise(toPaise(request.amountPaise, request.amount))}</p>
                </div>

                <Destination account={account} loading={loadingAccount} hasAccount={!!request.bankAccountId} />

                {(request.payoutReference || request.rejectionReason) && (
                    <dl className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
                        <Fact label="Transfer reference (UTR)" value={request.payoutReference} mono />
                        <Fact label="Reason for rejection" value={request.rejectionReason} />
                    </dl>
                )}
            </div>

            {request.status === 'pending' && canReview && (
                <div className="border-t border-line bg-raised/60 p-4 sm:px-5">
                    {!mode ? (
                        <div className="flex flex-wrap justify-end gap-2">
                            <button type="button" className="btn btn-danger" disabled={busy} onClick={() => start('reject')}><X /> Reject</button>
                            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => start('approve')}><Check /> Approve</button>
                        </div>
                    ) : (
                        <form onSubmit={submit}>
                            <Field
                                label={approving ? 'Bank transfer reference (UTR)' : 'Reason for rejection'} htmlFor={`v-${request.id}`}
                                hint={approving
                                    ? 'Send the transfer first, then record its UTR here. Approval does not move money by itself.'
                                    : 'The driver is told this. The held amount returns to their wallet automatically.'}
                            >
                                <input
                                    id={`v-${request.id}`} className="field" value={value} autoFocus autoComplete="off"
                                    aria-describedby={`v-${request.id}-note`} onChange={(e) => setValue(e.target.value)}
                                    placeholder={approving ? 'N123456789012345' : undefined}
                                />
                            </Field>
                            <div className="mt-3 flex flex-wrap justify-end gap-2">
                                <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => start(null)}>Cancel</button>
                                <button type="submit" className={`btn ${approving ? 'btn-primary' : 'btn-alarm'}`} disabled={!valid || busy}>
                                    {busy && <Spinner />}{approving ? 'Confirm approval' : 'Confirm rejection'}
                                </button>
                            </div>
                        </form>
                    )}
                </div>
            )}
        </section>
    );
}
