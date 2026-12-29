import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Route } from 'lucide-react';
import { given } from '../lib/customers';
import { formatDateTime, toDate } from '../lib/rideStatus';
import { useDiscardGuard } from '../lib/useDiscardGuard';
import { Avatar, ConfirmDialog, CopyId, Drawer, Fact, Field, Spinner } from './ui';

const FIELDS = ['name', 'phone', 'email', 'dob', 'gender', 'address', 'state', 'pincode', 'guardianName', 'guardianPhone'];

const formFor = (customer) => ({
    ...Object.fromEntries(FIELDS.map((key) => [key, customer[key] || ''])),
    wallet: customer.wallet || '0',
});

const Section = ({ title, children }) => (
    <section className="card p-4 sm:p-5">
        <h3 className="card-title mb-4">{title}</h3>
        <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
);

/** One customer's record. Mount it only while it is open, keyed by the customer. */
export default function CustomerDetailDrawer({ customer, onClose, onSave, isSaving, canEdit = true }) {
    const [form, setForm] = useState(() => formFor(customer));

    const original = formFor(customer);
    const dirty = Object.keys(form).some((key) => form[key] !== original[key]);
    const guard = useDiscardGuard(dirty, onClose);

    // "NA" is how the app stores an empty field: it reads as empty here, and
    // stays as it was unless someone types over it.
    const bind = (name) => ({
        id: `customer-${name}`, name, className: 'field', disabled: !canEdit,
        value: given(form[name]), onChange: (e) => setForm((prev) => ({ ...prev, [name]: e.target.value })),
    });

    const submit = (e) => {
        e.preventDefault();
        onSave({ ...customer, ...form });
    };

    const name = given(form.name) || 'Unknown customer';
    const when = (value) => (toDate(value) ? formatDateTime(value) : null);

    return (
        <Drawer
            size="lg" title={name} onClose={isSaving ? undefined : guard.requestClose}
            header={(
                <div className="flex items-center gap-4">
                    <Avatar name={given(form.name)} src={given(customer.photoUrl)} size={52} />
                    <div className="min-w-0">
                        <h2 className="truncate text-lg font-semibold text-fg capitalize">{name}</h2>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <CopyId id={customer.id} label="Copy customer ID" />
                            <Link to={`/rides?user=${customer.id}`} className="link inline-flex items-center gap-1 text-xs">
                                <Route className="size-3.5" /> Ride history
                            </Link>
                        </div>
                    </div>
                </div>
            )}
            footer={(
                <>
                    <p className="mr-auto text-sm text-fg-2 max-sm:w-full">
                        {!canEdit ? 'Your role can view this record but not change it.' : dirty ? 'You have unsaved changes.' : 'Changes apply when you save.'}
                    </p>
                    <button type="button" className="btn btn-default" onClick={onClose} disabled={isSaving}>{dirty ? 'Discard' : 'Close'}</button>
                    {canEdit && (
                        <button type="submit" form="customer-edit-form" className="btn btn-primary" disabled={isSaving}>
                            {isSaving && <Spinner />}{isSaving ? 'Saving…' : 'Save profile'}
                        </button>
                    )}
                </>
            )}
        >
            <form id="customer-edit-form" onSubmit={submit} className="flex flex-col gap-4">
                <Section title="Personal details">
                    <Field label="Full name" htmlFor="customer-name" required className="sm:col-span-2">
                        <input type="text" required {...bind('name')} />
                    </Field>
                    <Field label="Phone number" htmlFor="customer-phone"><input type="tel" {...bind('phone')} /></Field>
                    <Field label="Email address" htmlFor="customer-email"><input type="email" {...bind('email')} /></Field>
                    <Field label="Date of birth" htmlFor="customer-dob" hint="Cannot be changed here.">
                        <input type="text" {...bind('dob')} disabled placeholder="Not given" />
                    </Field>
                    <Field label="Gender" htmlFor="customer-gender" hint="Cannot be changed here.">
                        <input type="text" {...bind('gender')} disabled placeholder="Not given" />
                    </Field>
                </Section>

                <Section title="Address">
                    <Field label="Full address" htmlFor="customer-address" className="sm:col-span-2"><textarea rows={2} {...bind('address')} /></Field>
                    <Field label="State or region" htmlFor="customer-state"><input type="text" {...bind('state')} /></Field>
                    <Field label="Pincode" htmlFor="customer-pincode"><input type="text" inputMode="numeric" {...bind('pincode')} /></Field>
                </Section>

                <Section title="Emergency contact">
                    <Field label="Guardian name" htmlFor="customer-guardianName"><input type="text" {...bind('guardianName')} /></Field>
                    <Field label="Guardian phone" htmlFor="customer-guardianPhone"><input type="tel" {...bind('guardianPhone')} /></Field>
                </Section>

                <Section title="Wallet">
                    <Field label="Balance (₹)" htmlFor="customer-wallet"><input type="number" step="0.01" {...bind('wallet')} /></Field>
                </Section>

                <section className="card p-4 sm:p-5">
                    <dl className="grid grid-cols-2 gap-4">
                        <Fact label="Registered" keep value={when(customer.createdAt)} />
                        <Fact label="Last updated" keep value={when(customer.updatedAt)} />
                    </dl>
                </section>
            </form>

            {guard.asking && (
                <ConfirmDialog title="Discard your changes?" confirmLabel="Discard changes" cancelLabel="Keep editing" danger onConfirm={onClose} onClose={guard.keepEditing}>
                    What you changed on this customer has not been saved.
                </ConfirmDialog>
            )}
        </Drawer>
    );
}
