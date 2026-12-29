import { useState } from 'react';

/**
 * Pages through a list that is already in memory.
 *
 * `resetKey` is whatever the list was filtered by. When it changes the reader
 * goes back to page one; when the rows change underneath the same filter, they
 * stay where they are.
 */
export function usePagination(rows, { size = 50, resetKey = '' } = {}) {
    const [state, setState] = useState({ page: 1, key: resetKey });
    const pages = Math.max(1, Math.ceil(rows.length / size));
    const page = state.key === resetKey ? Math.min(state.page, pages) : 1;
    const start = (page - 1) * size;

    return {
        page,
        pages,
        total: rows.length,
        from: rows.length ? start + 1 : 0,
        to: Math.min(start + size, rows.length),
        rows: rows.slice(start, start + size),
        setPage: (next) => setState({ page: Math.min(Math.max(next, 1), pages), key: resetKey }),
    };
}
