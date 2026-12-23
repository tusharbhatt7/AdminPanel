import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../lib/useAuth';
import { PERMISSIONS } from '../lib/roles';
import { setRideAccess } from '../services/settingsService';
import { recordAudit, AUDIT_ACTIONS } from '../services/auditService';

const OPTIONS = [
    { value: null, label: 'Follow global', blurb: 'Uses the “stop ride requests when low” setting.' },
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
            <div role="radiogroup" aria-label="Ride access" className="flex flex-wrap gap-1 p-1 border rounded-lg bg-raised border-line w-fit">
                {OPTIONS.map((o) => (
                    <button
                        key={o.label} type="button" role="radio" aria-checked={current === o.value} disabled={!driver || !editable || busy}
                        onClick={() => choose(o.value)}
                        className={`px-3 py-1 rounded-md text-[12px] font-medium disabled:opacity-60 ${current === o.value ? 'bg-brand text-brand-fg' : 'text-fg-2 hover:text-fg'}`}
                    >
                        {o.label}
                    </button>
                ))}
            </div>
            <p className="mt-1.5 text-[12px] text-fg-3">{OPTIONS.find((o) => o.value === current)?.blurb ?? `Unrecognised value: ${current}`}</p>
        </div>
    );
}
