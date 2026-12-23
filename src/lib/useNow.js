import { useEffect, useState } from 'react';

/** Current time, ticking, so "waiting 4m" stays true on a screen left open. */
export function useNow(everyMs = 15_000) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), everyMs);
        return () => clearInterval(id);
    }, [everyMs]);
    return now;
}
