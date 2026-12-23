import { useEffect, useState } from 'react';
import { listenDriver } from '../services/settingsService';

/** drivers/{id}, live. */
export function useLiveDriver(driverId) {
    const [state, setState] = useState({ id: null, driver: null });
    useEffect(() => {
        if (!driverId) return undefined;
        const set = (driver) => setState({ id: driverId, driver });
        return listenDriver(driverId, set, () => set(null));
    }, [driverId]);
    const ready = state.id === driverId;
    return { driver: ready ? state.driver : null, loading: !!driverId && !ready };
}
