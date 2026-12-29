import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Maximize2, ImageOff } from 'lucide-react';
import { formatRupees } from '../lib/wallet';
import { looksEncrypted } from '../lib/pii';
import { formatDateTime, toDate } from '../lib/rideStatus';
import { useLiveDriver } from '../lib/useLiveDriver';
import { useDiscardGuard } from '../lib/useDiscardGuard';
import RideAccessControl from './RideAccessControl';
import { Avatar, Banner, ConfirmDialog, CopyId, Drawer, Fact, Field, Lightbox, Plate, Spinner, Tabs } from './ui';

const DOCUMENTS = [
    { name: 'selfie', title: 'Selfie' },
    { name: 'idFront', title: 'ID, front' },
    { name: 'idBack', title: 'ID, back' },
    { name: 'licenseFront', title: 'Driving licence, front' },
    { name: 'licenseBack', title: 'Driving licence, back' },
    { name: 'rcBook', title: 'Vehicle RC book' },
];

const DOCUMENT_STATUS = { pending: 'Pending', verified: 'Verified', rejected: 'Rejected' };
const DOCUMENT_TONE = { pending: 'warn', verified: 'ok', rejected: 'danger' };

const VEHICLES = [['bike', 'Bike (2W)'], ['auto', 'Auto (3W)'], ['sedan', 'Cab Sedan'], ['suv', 'Cab SUV'], ['mini', 'Cab Mini']];
const GENDERS = [['Male', 'Male'], ['Female', 'Female'], ['Other', 'Other']];
const STATUSES = [['Online', 'Online'], ['Offline', 'Offline'], ['Blocked', 'Blocked']];

const servicePrefix = (vehicleType) => {
    const v = (vehicleType || '').toLowerCase();
    if (v === '2w' || v === 'bike') return 'bike';
    if (v === '3w' || v === 'auto') return 'auto';
    if (v === 'sedan') return 'cabs_sedan';
    if (v === 'suv') return 'cabs_suv';
    if (v === 'mini' || v === 'hatchback') return 'cabs_mini';
    if (v === '4w') return 'cabs_sedan';
    return '';
};

const serviceSuffix = (service) => (service?.endsWith('_parcel') ? '_parcel' : service?.endsWith('_po') ? '_po' : '');

// walletBalance and totalEarnings are deliberately absent: they are shown
// read-only and must never travel in this form's payload.
const formFor = (driver) => ({
    name: driver.name || '',
    email: driver.email || '',
    phone: driver.phone || '',
    gender: driver.gender || '',
    dob: driver.dateOfBirth || driver.dob || '',
    vehicleType: driver.vehicleType || '',
    selectedService: driver.selectedService || '',
    status: driver.status || 'Offline',
    selfieUrl: driver.selfieUrl || driver.profileImageUrl || '',
    idFrontUrl: driver.idFrontUrl || driver.idFrontImageUrl || '',
    idBackUrl: driver.idBackUrl || driver.idBackImageUrl || '',
    licenseFrontUrl: driver.licenseFrontUrl || driver.licenseImageUrl || '',
    licenseBackUrl: driver.licenseBackUrl || '',
    rcBookUrl: driver.rcBookUrl || '',
    ...Object.fromEntries(DOCUMENTS.flatMap(({ name }) => [
        [`${name}Status`, driver[`${name}Status`] || 'pending'],
        [`${name}Reason`, driver[`${name}Reason`] || ''],
    ])),
});

/** Options for a select, keeping a stored value the list does not know about. */
const withStored = (options, value) =>
    (value && !options.some(([key]) => key === value) ? [[value, value[0].toUpperCase() + value.slice(1)], ...options] : options);

const Section = ({ title, aside = null, children }) => (
    <section className="card p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="card-title">{title}</h3>
            {aside}
        </div>
        {children}
    </section>
);

/** One driver's record. Mount it only while it is open, keyed by the driver. */
export default function DriverDetailDrawer({ driver, onClose, onSave, isSaving, canEdit = true }) {
    const [form, setForm] = useState(() => formFor(driver));
    const [tab, setTab] = useState('profile');
    const [enlarged, setEnlarged] = useState(null);
    // The driver here is whatever the list loaded; ride access must show the
    // value now, since the Low balance screen can change it too.
    const { driver: liveDriver } = useLiveDriver(driver.id);

    const original = formFor(driver);
    const dirty = Object.keys(form).some((key) => form[key] !== original[key]);
    const guard = useDiscardGuard(dirty, onClose);

    const verified = DOCUMENTS.filter(({ name }) => form[`${name}Status`] === 'verified').length;
    const allVerified = verified === DOCUMENTS.length;

    const set = (patch) => setForm((prev) => ({ ...prev, ...patch }));
    const onField = (e) => set({ [e.target.name]: e.target.value });

    const phoneEncrypted = looksEncrypted(form.phone);
    const changePhone = (value) =>
        // Clearing the box puts the stored number back rather than erasing one
        // that nobody here can read.
        set({ phone: value === '' && looksEncrypted(driver.phone) ? driver.phone : value });

    const changeVehicle = (vehicleType) => {
        const prefix = servicePrefix(vehicleType);
        set({ vehicleType, ...(prefix ? { selectedService: prefix + serviceSuffix(form.selectedService) } : {}) });
    };

    const changeServiceMode = (suffix) => set({
        selectedService: (form.selectedService.replace(/_parcel$|_po$/, '') || servicePrefix(form.vehicleType)) + suffix,
    });

    const submit = (e) => {
        e.preventDefault();
        // Verifying the last document approves the driver.
        const approved = allVerified ? true : driver.isApproved;
        onSave({
            ...driver,
            ...form,
            isApproved: approved,
            status: !driver.isApproved && approved ? 'approved' : form.status,
        });
    };

    const dobIsDate = !form.dob || /^\d{4}-\d{2}-\d{2}$/.test(form.dob);
    const plan = driver.subscriptionDetails;

    return (
        <Drawer
            size="lg" title={form.name || 'Unknown driver'} onClose={isSaving ? undefined : guard.requestClose}
            header={(
                <div className="flex items-center gap-4">
                    <Avatar name={form.name} src={form.selfieUrl} size={52} online={driver.isOnline === true} />
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <h2 className="truncate text-lg font-semibold text-fg">{form.name || 'Unknown driver'}</h2>
                            <span className={`pill ${driver.isApproved ? 'pill-ok' : driver.status === 'Blocked' ? 'pill-danger' : 'pill-warn'}`}>
                                {driver.isApproved ? 'Approved' : driver.status === 'Blocked' ? 'Blocked' : 'Waiting for approval'}
                            </span>
                            {driver.hasSubscription && <span className="pill pill-tag pill-violet">Subscribed</span>}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5">
                            <CopyId id={driver.id} label="Copy driver ID" />
                            <Plate value={driver.vehicleNumber} />
                        </div>
                    </div>
                </div>
            )}
            tabs={(
                <Tabs
                    label="Driver record" value={tab} onChange={setTab}
                    tabs={[
                        { key: 'profile', label: 'Profile and vehicle' },
                        { key: 'documents', label: <>Documents <span className={allVerified ? 'text-ok' : 'text-fg-3'}>{verified} of {DOCUMENTS.length} verified</span></> },
                    ]}
                />
            )}
            footer={(
                <>
                    <p className="mr-auto text-sm text-fg-2 max-sm:w-full">
                        {!canEdit ? 'Your role can view this record but not change it.' : dirty ? 'You have unsaved changes.' : 'Changes apply when you save.'}
                    </p>
                    <button type="button" className="btn btn-default" onClick={onClose} disabled={isSaving}>{dirty ? 'Discard' : 'Close'}</button>
                    {canEdit && (
                        <button type="submit" form="driver-edit-form" className="btn btn-primary" disabled={isSaving}>
                            {isSaving && <Spinner />}{isSaving ? 'Saving…' : 'Save profile'}
                        </button>
                    )}
                </>
            )}
        >
            {canEdit && allVerified && !driver.isApproved && (
                <Banner tone="ok"><strong>All six documents are verified.</strong> Saving will also approve this driver to take rides.</Banner>
            )}

            <form id="driver-edit-form" onSubmit={submit} className="flex flex-col gap-4">
                {tab === 'profile' && (
                    <>
                        <Section title="Personal details">
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field label="Full name" htmlFor="driver-name" required className="sm:col-span-2">
                                    <input id="driver-name" name="name" type="text" required className="field" value={form.name} onChange={onField} />
                                </Field>
                                <Field label="Phone number" htmlFor="driver-phone" hint={phoneEncrypted && 'Stored encrypted by the driver app. Type a number only to replace it.'}>
                                    <input
                                        id="driver-phone" type="tel" className="field" value={phoneEncrypted ? '' : form.phone}
                                        placeholder={phoneEncrypted ? 'Encrypted' : ''} onChange={(e) => changePhone(e.target.value)}
                                    />
                                </Field>
                                <Field label="Email address" htmlFor="driver-email">
                                    <input id="driver-email" name="email" type="email" className="field" value={form.email} onChange={onField} />
                                </Field>
                                <Field label="Gender" htmlFor="driver-gender">
                                    <select id="driver-gender" name="gender" className="field" value={form.gender} onChange={onField}>
                                        <option value="">Not set</option>
                                        {withStored(GENDERS, form.gender).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                    </select>
                                </Field>
                                <Field label="Date of birth" htmlFor="driver-dob" hint={!dobIsDate && `Stored as ${typeof form.dob === 'string' ? form.dob : formatDateTime(form.dob)}`}>
                                    <input id="driver-dob" name="dob" type="date" className="field" value={dobIsDate ? form.dob : ''} onChange={onField} />
                                </Field>
                            </div>
                        </Section>

                        <Section title="Vehicle and service">
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field label="Vehicle type" htmlFor="driver-vehicle">
                                    <select id="driver-vehicle" className="field" value={form.vehicleType} onChange={(e) => changeVehicle(e.target.value)}>
                                        <option value="">Not set</option>
                                        {withStored(VEHICLES, form.vehicleType).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                    </select>
                                </Field>
                                <Field label="Service mode" htmlFor="driver-mode" hint={<>Saved as <span className="font-mono text-fg-2">{form.selectedService || 'not set'}</span></>}>
                                    <select id="driver-mode" className="field" value={serviceSuffix(form.selectedService)} onChange={(e) => changeServiceMode(e.target.value)}>
                                        <option value="">Rides only</option>
                                        <option value="_parcel">Rides and parcels</option>
                                        <option value="_po">Parcels only</option>
                                    </select>
                                </Field>
                                <Field label="Operational status" htmlFor="driver-status">
                                    <select id="driver-status" name="status" className="field" value={form.status} onChange={onField}>
                                        {withStored(STATUSES, form.status).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                    </select>
                                </Field>
                            </div>
                        </Section>

                        {driver.hasSubscription && (
                            <Section title="Subscription" aside={<span className="pill pill-ok">{plan?.status || 'Active'}</span>}>
                                <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                                    <Fact label="Plan" value={plan?.planName || plan?.name || 'Premium plan'} />
                                    <Fact label="Started" keep value={formatDay(plan?.startDate)} />
                                    <Fact label="Ends" keep value={formatDay(plan?.endDate)} />
                                    <Fact label="Amount paid" value={plan?.amount ? `₹${plan.amount}` : null} />
                                </dl>
                            </Section>
                        )}

                        {/* Read-only on purpose. A balance saved from this form would undo
                            any ride that settled since it was opened, and would leave no
                            ledger row to explain it. */}
                        <Section
                            title="Wallet"
                            aside={<Link to={`/wallets?driver=${driver.id}`} className="link inline-flex items-center gap-1 text-sm">Open wallet <ArrowUpRight className="size-4" /></Link>}
                        >
                            <dl className="grid grid-cols-2 gap-4">
                                <div><dt className="label">Balance</dt><dd className="text-xl font-semibold text-fg">{formatRupees(driver.walletBalance ?? 0)}</dd></div>
                                <div><dt className="label">Total earnings</dt><dd className="text-xl font-semibold text-fg">{formatRupees(driver.totalEarnings ?? 0)}</dd></div>
                            </dl>
                            <p className="mt-3 text-xs text-fg-3">
                                The payment functions keep these figures. To correct one, open the wallet and use Adjust balance, which records why.
                            </p>
                            <div className="mt-4 border-t border-line pt-4">
                                <p className="field-label">Ride access when the balance is low</p>
                                <RideAccessControl driver={liveDriver} />
                            </div>
                        </Section>
                    </>
                )}

                {tab === 'documents' && (
                    <div className="grid gap-4 sm:grid-cols-2">
                        {DOCUMENTS.map(({ name, title }) => (
                            <DocumentCard
                                key={name} name={name} title={title} url={form[`${name}Url`]} status={form[`${name}Status`]} reason={form[`${name}Reason`]}
                                canEdit={canEdit} onChange={onField} onEnlarge={() => setEnlarged({ src: form[`${name}Url`], alt: `${title}, ${form.name}` })}
                            />
                        ))}
                    </div>
                )}
            </form>

            {enlarged && <Lightbox {...enlarged} onClose={() => setEnlarged(null)} />}
            {guard.asking && (
                <ConfirmDialog title="Discard your changes?" confirmLabel="Discard changes" cancelLabel="Keep editing" danger onConfirm={onClose} onClose={guard.keepEditing}>
                    What you changed on this driver has not been saved.
                </ConfirmDialog>
            )}
        </Drawer>
    );
}

const formatDay = (value) => toDate(value)?.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) ?? null;

function DocumentCard({ name, title, url, status, reason, canEdit, onChange, onEnlarge }) {
    return (
        <div className="card flex flex-col gap-3 p-3">
            <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-medium text-fg">{title}</h3>
                <span className={`pill pill-${DOCUMENT_TONE[status] ?? 'neutral'}`}>{DOCUMENT_STATUS[status] ?? status}</span>
            </div>

            {url ? (
                <button type="button" onClick={onEnlarge} aria-label={`Enlarge ${title}`} className="group relative block overflow-hidden rounded-lg bg-raised">
                    <img src={url} alt={title} loading="lazy" className="h-40 w-full object-cover" />
                    <span className="absolute right-2 bottom-2 grid size-8 place-items-center rounded-lg bg-black/60 text-white group-hover:bg-black/80">
                        <Maximize2 className="size-4" />
                    </span>
                </button>
            ) : (
                <div className="grid h-40 place-items-center rounded-lg bg-raised text-sm text-fg-3">
                    <span className="flex items-center gap-2"><ImageOff className="size-4" /> No image uploaded</span>
                </div>
            )}

            <select name={`${name}Status`} value={status} onChange={onChange} disabled={!canEdit} aria-label={`${title} status`} className="field">
                {withStored(Object.entries(DOCUMENT_STATUS), status).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>

            {status === 'rejected' && (
                <Field label="Reason for rejecting" htmlFor={`${name}-reason`}>
                    <input id={`${name}-reason`} name={`${name}Reason`} type="text" className="field" value={reason} disabled={!canEdit} onChange={onChange} placeholder="The driver sees this" />
                </Field>
            )}
        </div>
    );
}
