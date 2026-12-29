import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../lib/useAuth';
import { PERMISSIONS } from '../lib/roles';
import { setRideAccess } from '../services/settingsService';
import { recordAudit, AUDIT_ACTIONS } from '../services/auditService';
import { Segmented } from './ui';

const OPTIONS = [
    { value: null, label: 'Follow setting', blurb: 'Uses the “stop ride requests when the balance is low” setting.' },
    { value: 'allow', label: 'Always allow', blurb: 'Gets ride requests whatever the balance, and skips the cash-ride limit.' },
    { value: 'block', label: 'Block when low', blurb: 'Gets no ride requests while below the threshold.' },
];

/** Three-way control over drivers/{id}.walletRideAccess. `driver` must be live. */
export default function RideAccessControl({ driver }) {
    const { actor, can } = useAuth();
    const [busy, setBusy] = useState(false);
    const current = driver?.walletRideAccess ?? null;
    const editable = can(PERMISSIONS.WALLETS_WRITE);

    const choose = async (value) => {
        if (value === current) return;
        setBusy(true);
        try {
            await setRideAccess(driver.id, value);
            await recordAudit({
                actor, action: AUDIT_ACTIONS.RIDE_ACCESS_CHANGED, targetType: 'driver', targetId: driver.id,
                targetLabel: driver.name || driver.id, metadata: { from: current ?? 'global', to: value ?? 'global' },
            });
            toast.success('Ride access updated');
        } catch (e) {
            console.error('Ride access update failed:', e);
            toast.error('Ride access was not changed.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div>
            <Segmented
                label="Ride access when the balance is low" options={OPTIONS} value={current} onChange={choose}
                disabled={!driver || !editable || busy} className="w-full max-w-md max-sm:flex-col"
            />
            <p className="field-hint">
                {OPTIONS.find((o) => o.value === current)?.blurb ?? `Unrecognised value: ${current}`}
                {!editable && ' Your role cannot change this.'}
            </p>
        </div>
    );
}
