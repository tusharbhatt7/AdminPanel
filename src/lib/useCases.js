import { useEffect, useState } from 'react';
import { listenUnresolved, listenFinished } from '../services/safetyService';

const PAGE = 50;

/**
 * Accident reports or complaints: every unresolved one, plus a growing page of
 * finished ones. Two listeners so an old open case can never be pushed off the
 * end of the list by newer finished ones.
 */
export function useCases(name) {
    const [unresolved, setUnresolved] = useState(null);
    const [finished, setFinished] = useState(null);
    const [error, setError] = useState(null);
    const [finishedError, setFinishedError] = useState(null);
    const [size, setSize] = useState(PAGE);

    useEffect(() => listenUnresolved(name, setUnresolved, setError), [name]);
    useEffect(() => listenFinished(name, size, setFinished, setFinishedError), [name, size]);

    return {
        unresolved: unresolved ?? [],
        finished: finished ?? [],
        loading: !unresolved && !error,
        error: error ?? finishedError,
        hasMore: (finished?.length ?? 0) >= size,
        loadMore: () => setSize((n) => n + PAGE),
    };
}
