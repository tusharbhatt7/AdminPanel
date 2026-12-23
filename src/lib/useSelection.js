import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Which row is open, kept in the URL.
 *
 * The first row is opened by default, and then pinned. Left as "whichever is
 * first", a new alert arriving at the top would replace the one being worked on
 * and throw away a half-written note.
 */
export function useSelection(param, rows) {
    const [params, setParams] = useSearchParams();
    const wanted = params.get(param);
    const selected = rows.find((r) => r.id === wanted) ?? rows[0] ?? null;
    const id = selected?.id ?? null;

    useEffect(() => {
        if (id && id !== wanted) setParams({ [param]: id }, { replace: true });
    }, [id, wanted, param, setParams]);

    return [selected, (next) => setParams({ [param]: next }, { replace: true })];
}
