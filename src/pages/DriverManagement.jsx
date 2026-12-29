import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { RotateCw, Users } from 'lucide-react';
import { fetchDrivers, updateDriverDetails } from '../services/driverService';
import DriverDetailDrawer from '../components/DriverDetailDrawer';
import ExportButton from '../components/ExportButton';
import PresetBanner from '../components/PresetBanner';
import {
    Avatar, Banner, ConfirmDialog, CopyId, DataTable, DateCell, Empty, LoadError, PageHeader, Pager, Plate, Private, RowButton, SearchField,
} from '../components/ui';
import { formatDateTime, toDate } from '../lib/rideStatus';
import { looksEncrypted } from '../lib/pii';
import { vehicleLabel } from '../lib/vehicles';
import { useAuth } from '../lib/useAuth';
import { usePagination } from '../lib/usePagination';
import { PERMISSIONS } from '../lib/roles';
import { recordAudit, AUDIT_ACTIONS } from '../services/auditService';

const DAY = 86400_000;
const joinedAt = (driver) => toDate(driver.createdAt)?.getTime() ?? 0;

// Presets the dashboard cards link into. Kept here rather than as extra dropdown
// filters so the page's own controls stay as they were.
const buildDriverPresets = (days) => ({
    online: {
        label: 'Drivers online',
        description: 'Currently online and reachable.',
        match: (d) => d.isOnline === true,
    },
    new: {
        label: 'New drivers',
        description: `Joined in the last ${days} days.`,
        match: (d) => joinedAt(d) >= Date.now() - days * DAY,
    },
    pending: {
        label: 'Drivers to verify',
        description: 'Not approved yet, so they cannot take rides.',
        match: (d) => !d.isApproved,
    },
    suspended: {
        label: 'Suspended drivers',
        description: 'Blocked by the team.',
        match: (d) => d.status === 'Blocked',
    },
});

const VEHICLES = ['Mini', 'Sedan', 'SUV', 'Bike', 'Auto', 'Parcel'];
const DOCUMENTS = ['idFront', 'idBack', 'licenseFront', 'licenseBack', 'rcBook', 'selfie'];

const isNew = (driver) => !driver.isApproved && !!driver.createdAt && Date.now() - joinedAt(driver) <= DAY;

const statusOf = (driver) => {
    if (driver.isApproved) return { label: 'Approved', tone: 'ok' };
    return driver.status === 'Blocked' ? { label: 'Blocked', tone: 'danger' } : { label: 'Not approved', tone: 'warn' };
};

const StatusPill = ({ driver }) => {
    const { label, tone } = statusOf(driver);
    return <span className={`pill pill-${tone}`}>{label}</span>;
};

const csvRow = (d) => ({
    ID: d.id,
    Name: d.name ?? '',
    Phone: looksEncrypted(d.phone) ? 'Encrypted' : d.phone ?? '',
    Email: d.email ?? '',
    Vehicle: vehicleLabel(d.vehicleType) ?? '',
    'Vehicle number': looksEncrypted(d.vehicleNumber) ? 'Encrypted' : d.vehicleNumber ?? '',
    Status: statusOf(d).label,
    Joined: d.createdAt ? formatDateTime(d.createdAt) : '',
});

/** What pressing the row's button will do, in the words the dialog uses. */
const approvalStep = (driver) => {
    if (driver.isApproved) {
        return {
            button: 'De-approve', title: 'De-approve this driver?', confirm: 'De-approve driver', danger: true,
            body: 'will no longer be able to accept rides, their account will be blocked, and all six documents will be marked rejected.',
        };
    }
    if (driver.status === 'Blocked') {
        return {
            button: 'Unblock', title: 'Unblock and approve this driver?', confirm: 'Unblock driver', danger: false,
            body: 'will be able to accept rides again straight away, and all six documents will be marked verified.',
        };
    }
    return {
        button: 'Approve', title: 'Approve this driver?', confirm: 'Approve driver', danger: false,
        body: 'will be able to use the driver app and receive ride requests straight away. All six documents will be marked verified.',
    };
};

export default function DriverManagement() {
    const { actor, can } = useAuth();
    const mayWrite = can(PERMISSIONS.DRIVERS_WRITE);
    const location = useLocation();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();

    const presetKey = searchParams.get('preset');
    const presetDays = Number(searchParams.get('days')) || 30;
    const preset = buildDriverPresets(presetDays)[presetKey] ?? null;

    const [drivers, setDrivers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState('All');
    const [vehicle, setVehicle] = useState('All');

    const [approving, setApproving] = useState(null);
    const [approvalBusy, setApprovalBusy] = useState(false);
    const [saving, setSaving] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            setDrivers(await fetchDrivers());
            setError(null);
        } catch (e) {
            console.error('Drivers failed:', e);
            setError(e);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    // The open record lives in the URL, so it survives a reload and can be
    // pasted to a colleague.
    const openId = searchParams.get('driver');
    const openDriver = drivers.find((d) => d.id === openId) ?? null;

    const setOpen = useCallback((id) => setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        if (id) next.set('driver', id); else next.delete('driver');
        return next;
    }, { replace: true }), [setSearchParams]);

    // The top bar hands a driver over in router state.
    const handedOver = location.state?.selectedDriverId;
    useEffect(() => {
        if (handedOver) navigate(`${location.pathname}?driver=${handedOver}`, { replace: true, state: {} });
    }, [handedOver, navigate, location.pathname]);

    const saveDetails = async (updated) => {
        setSaving(true);
        try {
            await updateDriverDetails(updated.id, updated);
            setDrivers((rows) => rows.map((d) => (d.id === updated.id ? updated : d)));
            await recordAudit({
                actor, action: AUDIT_ACTIONS.DRIVER_UPDATED, targetType: 'driver',
                targetId: updated.id, targetLabel: updated.name || updated.id,
            });
            toast.success('Driver saved');
            setOpen(null);
        } catch (e) {
            console.error('Driver save failed:', e);
            toast.error('The driver was not saved. Check your permissions and try again.');
        } finally {
            setSaving(false);
        }
    };

    const changeApproval = async () => {
        const driver = approving;
        const approve = !driver.isApproved;
        // Approving marks every document verified; de-approving marks them rejected.
        const patch = {
            isApproved: approve,
            status: approve ? 'approved' : 'Blocked',
            ...Object.fromEntries(DOCUMENTS.map((name) => [`${name}Status`, approve ? 'verified' : 'rejected'])),
        };
        const replace = (next) => setDrivers((rows) => rows.map((d) => (d.id === driver.id ? next : d)));
        const audit = { actor, action: AUDIT_ACTIONS.DRIVER_APPROVAL_CHANGED, targetType: 'driver', targetId: driver.id, targetLabel: driver.name || driver.id };

        setApprovalBusy(true);
        replace({ ...driver, ...patch });
        try {
            await updateDriverDetails(driver.id, patch);
            await recordAudit({ ...audit, metadata: { from: !approve, to: approve, status: patch.status } });
            toast.success(approve ? 'Driver approved' : 'Driver de-approved');
        } catch (e) {
            console.error('Approval change failed:', e);
            replace(driver);
            await recordAudit({ ...audit, status: 'failure', metadata: { attempted: approve, reason: e.code || 'unknown' } });
            toast.error('The driver was not changed. Check your permissions and try again.');
        } finally {
            setApprovalBusy(false);
            setApproving(null);
        }
    };

    const rows = useMemo(() => {
        const q = search.trim().toLowerCase();
        return drivers
            .filter((d) => !q || [d.name, d.phone, d.email, d.vehicleNumber, d.id].some((f) => f && String(f).toLowerCase().includes(q)))
            .filter((d) => status === 'All' || (status === 'Approved' ? d.isApproved : !d.isApproved))
            .filter((d) => vehicle === 'All' || (d.vehicleType || 'Unassigned').toLowerCase() === vehicle.toLowerCase())
            .filter((d) => (preset ? preset.match(d) : true))
            .sort((a, b) => joinedAt(b) - joinedAt(a));
        // `preset` is rebuilt every render; its key and days are what identify it.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [drivers, search, status, vehicle, presetKey, presetDays]);

    const page = usePagination(rows, { resetKey: [search, status, vehicle, presetKey, presetDays].join('|') });

    const ApprovalButton = (driver) => {
        const step = approvalStep(driver);
        return (
            <button
                type="button" disabled={!mayWrite} title={mayWrite ? undefined : 'Your role cannot change driver approval'}
                className={`btn btn-sm ${driver.isApproved ? 'btn-ghost' : driver.status === 'Blocked' ? 'btn-default' : 'btn-primary'}`}
                onClick={(e) => { e.stopPropagation(); setApproving(driver); }}
            >
                {step.button}
            </button>
        );
    };

    const Name = (driver) => (
        <div className="flex min-w-0 items-center gap-3">
            <Avatar name={driver.name} online={driver.isOnline === true} />
            <div className="min-w-0">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                    <RowButton>{driver.name || 'Unknown'}</RowButton>
                    {isNew(driver) && <span className="pill pill-tag pill-brand">New</span>}
                    {driver.hasSubscription && <span className="pill pill-tag pill-violet">Subscribed</span>}
                </div>
                <CopyId id={driver.id} show={`${driver.id.slice(0, 10)}…`} label="Copy driver ID" />
            </div>
        </div>
    );

    const Vehicle = (driver) => (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={driver.vehicleType ? '' : 'text-fg-3'}>{vehicleLabel(driver.vehicleType) ?? 'Not set'}</span>
            <Plate value={driver.vehicleNumber} />
        </div>
    );

    const columns = [
        { key: 'driver', header: 'Driver', cell: Name },
        {
            key: 'contact', header: 'Contact',
            cell: (d) => (
                <div className="min-w-0">
                    <p className="whitespace-nowrap"><Private value={d.phone} missing="No phone" /></p>
                    <p className="max-w-48 truncate text-xs text-fg-3 @max-[60rem]:max-w-44 @max-[52rem]:max-w-36" title={d.email || undefined}>{d.email || 'No email'}</p>
                </div>
            ),
        },
        { key: 'vehicle', header: 'Vehicle', cell: Vehicle },
        { key: 'status', header: 'Status', cell: (d) => <StatusPill driver={d} /> },
        { key: 'joined', header: 'Joined', cell: (d) => <DateCell value={d.createdAt} /> },
        { key: 'action', header: 'Action', hideHeader: true, num: true, pin: true, cell: ApprovalButton },
    ];

    const step = approving && approvalStep(approving);

    return (
        <div className="flex flex-col gap-5">
            <PageHeader
                title="Drivers"
                actions={<ExportButton name="drivers" rows={rows} toRow={csvRow} allowed={mayWrite} actor={actor} />}
            >
                View, search and approve driver registrations.
            </PageHeader>

            {preset && (
                <PresetBanner
                    label={preset.label} description={preset.description} count={loading ? undefined : rows.length}
                    onClear={() => setSearchParams({}, { replace: true })}
                />
            )}
            {!loading && openId && !openDriver && !error && (
                <Banner tone="warn" action={<button type="button" className="btn btn-default btn-sm" onClick={() => setOpen(null)}>Show all drivers</button>}>
                    There is no driver with the ID <span className="font-mono text-xs text-fg">{openId}</span>.
                </Banner>
            )}
            {error && (
                <div className="flex flex-col items-start gap-3">
                    <LoadError error={error} what="Drivers" />
                    <button type="button" className="btn btn-default" onClick={load}><RotateCw /> Try again</button>
                </div>
            )}

            {!error && (
                <section className="card overflow-hidden">
                    <div className="flex flex-wrap items-center gap-2.5 border-b border-line p-3 sm:px-4">
                        <SearchField value={search} onChange={setSearch} placeholder="Search name, phone, email or plate" className="w-full md:max-w-xs" />
                        <select value={vehicle} onChange={(e) => setVehicle(e.target.value)} aria-label="Vehicle" className="field w-auto max-md:flex-1">
                            <option value="All">All vehicles</option>
                            {VEHICLES.map((v) => <option key={v} value={v}>{v}</option>)}
                        </select>
                        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" className="field w-auto max-md:flex-1">
                            <option value="All">All statuses</option>
                            <option value="Approved">Approved</option>
                            <option value="Pending">Not approved</option>
                        </select>
                        {!loading && (
                            <p className="ml-auto text-sm text-fg-2 max-md:w-full">
                                <span className="font-semibold text-fg tabular-nums">{rows.length.toLocaleString('en-IN')}</span> {rows.length === 1 ? 'driver' : 'drivers'}
                            </p>
                        )}
                    </div>

                    <DataTable
                        label="Drivers" columns={columns} rows={page.rows} loading={loading} minWidth="44rem" skeletonRows={8}
                        onRowClick={(driver) => setOpen(driver.id)}
                        empty={<Empty icon={Users} title="No drivers found">Try a different search or filter.</Empty>}
                        footer={<Pager {...page} />}
                        card={(driver) => (
                            <div className="flex flex-col gap-3">
                                <div className="flex items-start justify-between gap-3">{Name(driver)}<StatusPill driver={driver} /></div>
                                <div className="grid grid-cols-2 gap-3 text-sm">
                                    <div className="min-w-0"><p className="label">Phone</p><Private value={driver.phone} missing="No phone" /></div>
                                    <div className="min-w-0"><p className="label">Vehicle</p>{Vehicle(driver)}</div>
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                    <p className="text-xs text-fg-3">Joined {driver.createdAt ? formatDateTime(driver.createdAt) : 'date not recorded'}</p>
                                    {ApprovalButton(driver)}
                                </div>
                            </div>
                        )}
                    />
                </section>
            )}

            {approving && (
                <ConfirmDialog
                    title={step.title} confirmLabel={step.confirm} danger={step.danger} busy={approvalBusy}
                    onConfirm={changeApproval} onClose={() => setApproving(null)}
                >
                    <strong>{approving.name || 'This driver'}</strong> {step.body}
                </ConfirmDialog>
            )}

            {openDriver && (
                <DriverDetailDrawer
                    key={openDriver.id} driver={openDriver} canEdit={mayWrite} isSaving={saving}
                    onSave={saveDetails} onClose={() => setOpen(null)}
                />
            )}
        </div>
    );
}
