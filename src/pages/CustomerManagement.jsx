import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { RotateCw, Users } from 'lucide-react';
import { fetchCustomers, updateCustomerDetails } from '../services/customerService';
import CustomerDetailDrawer from '../components/CustomerDetailDrawer';
import ExportButton from '../components/ExportButton';
import PresetBanner from '../components/PresetBanner';
import {
    Avatar, Banner, CopyId, DataTable, DateCell, Empty, LoadError, PageHeader, Pager, RowButton, SearchField,
} from '../components/ui';
import { given, walletOf } from '../lib/customers';
import { formatDateTime, toDate } from '../lib/rideStatus';
import { formatRupees } from '../lib/wallet';
import { useAuth } from '../lib/useAuth';
import { usePagination } from '../lib/usePagination';
import { PERMISSIONS } from '../lib/roles';
import { recordAudit, AUDIT_ACTIONS } from '../services/auditService';

// Preset the dashboard's new sign-ups link into.
const buildCustomerPresets = (days) => ({
    new: {
        label: 'New customers',
        description: `Customers who signed up in the last ${days} days.`,
        match: (c) => {
            const created = toDate(c.createdAt);
            return !!created && created.getTime() >= Date.now() - days * 86400_000;
        },
    },
});

const nameOf = (customer) => given(customer.name) || 'Unknown';
const areaOf = (customer) => [given(customer.state), given(customer.pincode)].filter(Boolean).join(', ');

const csvRow = (c) => ({
    ID: c.id,
    Name: given(c.name),
    Phone: given(c.phone),
    Email: given(c.email),
    'Wallet (₹)': walletOf(c).toFixed(2),
    Address: given(c.address),
    State: given(c.state),
    Pincode: given(c.pincode),
    Joined: toDate(c.createdAt) ? formatDateTime(c.createdAt) : '',
});

const Name = ({ customer }) => (
    <div className="flex min-w-0 items-center gap-3">
        <Avatar name={given(customer.name)} src={given(customer.photoUrl)} />
        <div className="min-w-0 capitalize">
            <RowButton>{nameOf(customer)}</RowButton>
            <div className="normal-case"><CopyId id={customer.id} show={`${customer.id.slice(0, 10)}…`} label="Copy customer ID" /></div>
        </div>
    </div>
);

const Contact = ({ customer }) => (
    <div className="min-w-0">
        <p className="whitespace-nowrap">{given(customer.phone) || <span className="text-fg-3">No phone</span>}</p>
        <p className="max-w-60 truncate text-xs text-fg-3 @max-[52rem]:max-w-44">{given(customer.email) || 'No email'}</p>
    </div>
);

const Location = ({ customer }) => (
    <div className="min-w-0">
        <p className="max-w-64 truncate @max-[52rem]:max-w-44" title={given(customer.address) || undefined}>
            {given(customer.address) || <span className="text-fg-3">Not given</span>}
        </p>
        <p className="text-xs text-fg-3">{areaOf(customer)}</p>
    </div>
);

const COLUMNS = [
    { key: 'customer', header: 'Customer', cell: (c) => <Name customer={c} /> },
    { key: 'contact', header: 'Contact', cell: (c) => <Contact customer={c} /> },
    { key: 'wallet', header: 'Wallet', num: true, cell: (c) => formatRupees(walletOf(c)) },
    { key: 'location', header: 'Location', cell: (c) => <Location customer={c} /> },
    { key: 'joined', header: 'Joined', cell: (c) => <DateCell value={c.createdAt} /> },
];

export default function CustomerManagement() {
    const { actor, can } = useAuth();
    const mayWrite = can(PERMISSIONS.CUSTOMERS_WRITE);
    const [searchParams, setSearchParams] = useSearchParams();

    const presetKey = searchParams.get('preset');
    const presetDays = Number(searchParams.get('days')) || 30;
    const preset = buildCustomerPresets(presetDays)[presetKey] ?? null;

    const [customers, setCustomers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [search, setSearch] = useState('');
    const [saving, setSaving] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            setCustomers(await fetchCustomers());
            setError(null);
        } catch (e) {
            console.error('Customers failed:', e);
            setError(e);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    // The open record lives in the URL, so a link from a ride or a ledger row
    // opens the person, and a reload keeps them open.
    const openId = searchParams.get('customer');
    const openCustomer = customers.find((c) => c.id === openId) ?? null;

    const setOpen = (id) => setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        if (id) next.set('customer', id); else next.delete('customer');
        return next;
    }, { replace: true });

    const save = async (updated) => {
        setSaving(true);
        try {
            await updateCustomerDetails(updated.id, updated);
            setCustomers((rows) => rows.map((c) => (c.id === updated.id ? updated : c)));
            await recordAudit({
                actor, action: AUDIT_ACTIONS.CUSTOMER_UPDATED, targetType: 'customer',
                targetId: updated.id, targetLabel: updated.name || updated.id,
            });
            toast.success('Customer saved');
            setOpen(null);
        } catch (e) {
            console.error('Customer save failed:', e);
            toast.error('The customer was not saved. Check your permissions and try again.');
        } finally {
            setSaving(false);
        }
    };

    const rows = useMemo(() => {
        const q = search.trim().toLowerCase();
        return customers
            .filter((c) => !q || [c.name, c.phone, c.email, c.id].some((f) => f && String(f).toLowerCase().includes(q)))
            .filter((c) => (preset ? preset.match(c) : true));
        // `preset` is rebuilt every render; its key and days are what identify it.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [customers, search, presetKey, presetDays]);

    const page = usePagination(rows, { resetKey: [search, presetKey, presetDays].join('|') });

    return (
        <div className="flex flex-col gap-5">
            <PageHeader
                title="Customers"
                actions={<ExportButton name="customers" rows={rows} toRow={csvRow} allowed={mayWrite} actor={actor} />}
            >
                View and search registered customers.
            </PageHeader>

            {preset && (
                <PresetBanner
                    label={preset.label} description={preset.description} count={loading ? undefined : rows.length}
                    onClear={() => setSearchParams({}, { replace: true })}
                />
            )}
            {!loading && openId && !openCustomer && !error && (
                <Banner tone="warn" action={<button type="button" className="btn btn-default btn-sm" onClick={() => setOpen(null)}>Show all customers</button>}>
                    There is no customer with the ID <span className="font-mono text-xs text-fg">{openId}</span>.
                </Banner>
            )}
            {error && (
                <div className="flex flex-col items-start gap-3">
                    <LoadError error={error} what="Customers" />
                    <button type="button" className="btn btn-default" onClick={load}><RotateCw /> Try again</button>
                </div>
            )}

            {!error && (
                <section className="card overflow-hidden">
                    <div className="flex flex-wrap items-center gap-2.5 border-b border-line p-3 sm:px-4">
                        <SearchField value={search} onChange={setSearch} placeholder="Search name, phone or email" className="w-full md:max-w-xs" />
                        {!loading && (
                            <p className="ml-auto text-sm text-fg-2 max-md:w-full">
                                <span className="font-semibold text-fg tabular-nums">{rows.length.toLocaleString('en-IN')}</span> {rows.length === 1 ? 'customer' : 'customers'}
                            </p>
                        )}
                    </div>

                    <DataTable
                        label="Customers" columns={COLUMNS} rows={page.rows} loading={loading} minWidth="44rem" skeletonRows={8}
                        onRowClick={(customer) => setOpen(customer.id)}
                        empty={<Empty icon={Users} title="No customers found">Try a different search.</Empty>}
                        footer={<Pager {...page} />}
                        card={(customer) => (
                            <div className="flex flex-col gap-3">
                                <div className="flex items-start justify-between gap-3">
                                    <Name customer={customer} />
                                    <p className="font-semibold text-fg">{formatRupees(walletOf(customer))}</p>
                                </div>
                                <div className="grid grid-cols-2 gap-3 text-sm">
                                    <div className="min-w-0"><p className="label">Contact</p><Contact customer={customer} /></div>
                                    <div className="min-w-0"><p className="label">Location</p><Location customer={customer} /></div>
                                </div>
                                <p className="text-xs text-fg-3">Joined {toDate(customer.createdAt) ? formatDateTime(customer.createdAt) : 'date not recorded'}</p>
                            </div>
                        )}
                    />
                </section>
            )}

            {openCustomer && (
                <CustomerDetailDrawer
                    key={openCustomer.id} customer={openCustomer} canEdit={mayWrite} isSaving={saving}
                    onSave={save} onClose={() => setOpen(null)}
                />
            )}
        </div>
    );
}
