import React, { useState, useEffect } from 'react';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { db } from '../firebase';
import { CreditCard } from 'lucide-react';
import {
    CopyId, DataTable, DateCell, Empty, LoadError, PageHeader, Pager, Plate, Private, SearchField,
} from '../components/ui';
import { given } from '../lib/customers';
import { formatDateTime, toDate } from '../lib/rideStatus';
import { usePagination } from '../lib/usePagination';

const money = (n) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;
const sentence = (text) => text && `${String(text)[0].toUpperCase()}${String(text).slice(1)}`;

const METHODS = { upi: 'UPI', emi: 'EMI', netbanking: 'Net banking' };
const methodOf = (payment) => METHODS[String(payment.paymentMethod).toLowerCase()] ?? sentence(payment.paymentMethod);
const customerOf = (payment) => given(payment.userName) || given(payment.userEmail);

const Status = ({ payment }) => (
    <span className={`pill ${payment.status === 'success' ? 'pill-ok' : 'pill-danger'}`}>{sentence(payment.status) || 'Unknown'}</span>
);

const PaymentId = ({ payment }) => <CopyId id={payment.paymentId || payment.id} label="Copy payment ID" className="text-xs text-fg" />;

const Driver = ({ payment }) => (
    <div className="flex flex-col items-start gap-1">
        <Private value={payment.driverName} />
        <Plate value={payment.vehicleNumber} />
    </div>
);

const COLUMNS = [
    { key: 'id', header: 'Payment ID', cell: (p) => <PaymentId payment={p} /> },
    { key: 'customer', header: 'Customer', cell: (p) => <Private value={customerOf(p)} /> },
    { key: 'driver', header: 'Driver', cell: (p) => <Driver payment={p} /> },
    { key: 'amount', header: 'Amount', num: true, className: 'font-medium', cell: (p) => money(p.amount) },
    { key: 'method', header: 'Method', cell: (p) => <Private value={methodOf(p)} /> },
    { key: 'status', header: 'Status', cell: (p) => <Status payment={p} /> },
    { key: 'when', header: 'When', cell: (p) => <DateCell value={p.createdAt} /> },
];

export default function Payments() {
    const [state, setState] = useState({ status: 'loading', rows: [] });
    const [search, setSearch] = useState('');

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                let snap;
                try {
                    snap = await getDocs(query(collection(db, 'payments'), orderBy('createdAt', 'desc')));
                } catch {
                    snap = await getDocs(collection(db, 'payments'));
                }
                const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
                    .sort((a, b) => (toDate(b.createdAt)?.getTime() ?? 0) - (toDate(a.createdAt)?.getTime() ?? 0));
                if (!cancelled) setState({ status: 'ok', rows });
            } catch (error) {
                console.error('Payments failed:', error);
                if (!cancelled) setState({ status: 'error', rows: [], error });
            }
        })();
        return () => { cancelled = true; };
    }, []);

    const q = search.trim().toLowerCase();
    const rows = q
        ? state.rows.filter((p) => [p.paymentId, p.userName, p.userEmail, p.status, p.paymentMethod, p.rideId]
            .some((f) => f && String(f).toLowerCase().includes(q)))
        : state.rows;
    const page = usePagination(rows, { resetKey: q });

    const total = rows.reduce((a, p) => a + (typeof p.amount === 'number' ? p.amount : 0), 0);

    return (
        <div className="flex flex-col gap-5">
            <PageHeader title="Payments">Razorpay transaction ledger.</PageHeader>

            {state.status === 'error' ? <LoadError error={state.error} what="Payments" /> : (
                <section className="card overflow-hidden">
                    <div className="flex flex-wrap items-center gap-2.5 border-b border-line p-3 sm:px-4">
                        <SearchField value={search} onChange={setSearch} placeholder="Search payment ID, customer or status" className="w-full md:max-w-sm" />
                        {state.status === 'ok' && (
                            <p className="ml-auto text-sm text-fg-2 max-md:w-full">
                                <span className="font-semibold text-fg tabular-nums">{money(total)}</span> in {rows.length.toLocaleString('en-IN')} {rows.length === 1 ? 'payment' : 'payments'}
                            </p>
                        )}
                    </div>
                    <DataTable
                        label="Payments" columns={COLUMNS} rows={page.rows} loading={state.status === 'loading'} minWidth="44rem"
                        empty={<Empty icon={CreditCard} title="No payments found">{q && 'Try a different search.'}</Empty>} footer={<Pager {...page} />}
                        card={(p) => (
                            <div className="flex items-start justify-between gap-4 text-sm">
                                <div className="min-w-0">
                                    <p className="font-medium text-fg"><Private value={customerOf(p)} /></p>
                                    <PaymentId payment={p} />
                                    <Driver payment={p} />
                                </div>
                                <div className="flex shrink-0 flex-col items-end gap-1.5 text-right">
                                    <p className="font-semibold text-fg tabular-nums">{money(p.amount)}</p>
                                    <Status payment={p} />
                                    <p className="text-xs text-fg-3">{p.paymentMethod && `${methodOf(p)}, `}{formatDateTime(p.createdAt)}</p>
                                </div>
                            </div>
                        )}
                    />
                </section>
            )}
        </div>
    );
}
