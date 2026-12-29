import { useEffect, useState } from 'react';
import { useLocation, useNavigationType, useSearchParams } from 'react-router-dom';

/**
 * Which row is open, kept in the URL.
 *
 * The first row is opened by default, and then pinned. Left as "whichever is
 * first", a new alert arriving at the top would replace the one being worked on
 * and throw away a half-written note.
 *
 * `chosen` says whether a person asked for this row, by a click or a link. On
 * a small screen that decides between showing the list and showing the row.
 */
export function useSelection(param, rows) {
    const [params, setParams] = useSearchParams();
    const wanted = params.get(param);
    const selected = rows.find((r) => r.id === wanted) ?? rows[0] ?? null;
    const id = selected?.id ?? null;

    const { key } = useLocation();
    const arrivedBy = useNavigationType();
    const [seen, setSeen] = useState(key);
    const [chosen, setChosen] = useState(() => params.has(param));
    if (key !== seen) {
        setSeen(key);
        // Pinning a row replaces the URL; only a link or the back button is a choice.
        if (arrivedBy !== 'REPLACE') setChosen(params.has(param));
    }

    useEffect(() => {
        if (id && id !== wanted) setParams({ [param]: id }, { replace: true });
    }, [id, wanted, param, setParams]);

    const select = (next) => {
        setChosen(true);
        setParams({ [param]: next }, { replace: true });
    };

    return { selected, select, chosen, unchoose: () => setChosen(false) };
}
