import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { Empty } from './States';

const CARD = 'min-w-0 border-b border-line p-4 sm:odd:border-r';

/**
 * Every list of records in the panel.
 *
 * A table where there is room for one. On a phone, or a tablet held upright,
 * each record becomes a card: `card` draws it, or the columns are listed as
 * label and value. Only one of the two is ever in the document.
 *
 * A column marked `pin` stays in view when the table scrolls sideways.
 *
 * A row opens its record wherever it is clicked. For the keyboard, wrap what
 * names the record in <RowButton>.
 */
export default function DataTable({
    columns, rows, rowKey = (row) => row.id, card, onRowClick, rowClassName,
    loading = false, skeletonRows = 6, empty, minWidth = '44rem', footer = null, label,
}) {
    const compact = useMediaQuery('(max-width: 859px)');
    const rowClass = (row) => `${onRowClick ? 'row-link' : ''} ${rowClassName?.(row) ?? ''}`;

    if (!loading && rows.length === 0) return <>{typeof empty === 'string' ? <Empty>{empty}</Empty> : empty}{footer}</>;

    if (compact) {
        return (
            <>
                <ul aria-label={label} aria-busy={loading} className="-mb-px grid sm:grid-cols-2">
                    {loading
                        ? Array.from({ length: 4 }).map((_, i) => <li key={i} className={CARD}><div className="skeleton h-16" /></li>)
                        : rows.map((row) => (
                            <li
                                key={rowKey(row)} onClick={onRowClick ? () => onRowClick(row) : undefined}
                                className={`${CARD} ${onRowClick ? 'cursor-pointer active:bg-hover' : ''} ${rowClassName?.(row) ?? ''}`}
                            >
                                {card ? card(row) : (
                                    <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2">
                                        {columns.map((column) => (
                                            <React.Fragment key={column.key}>
                                                <dt className="label">{column.header}</dt>
                                                <dd className="min-w-0 text-right text-sm">{column.cell(row)}</dd>
                                            </React.Fragment>
                                        ))}
                                    </dl>
                                )}
                            </li>
                        ))}
                </ul>
                {footer}
            </>
        );
    }

    return (
        <>
            <div className="@container overflow-x-auto">
                <table className="tbl" style={{ minWidth }} aria-label={label} aria-busy={loading}>
                    <thead>
                        <tr>
                            {columns.map((column) => (
                                <th key={column.key} scope="col" className={`${column.num ? 'num' : ''} ${column.pin ? 'pin' : ''}`} style={column.width ? { width: column.width } : undefined}>
                                    {column.hideHeader ? <span className="sr-only">{column.header}</span> : column.header}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {loading
                            ? Array.from({ length: skeletonRows }).map((_, i) => (
                                <tr key={i}><td colSpan={columns.length}><div className="skeleton h-9" /></td></tr>
                            ))
                            : rows.map((row) => (
                                <tr key={rowKey(row)} className={rowClass(row)} onClick={onRowClick ? () => onRowClick(row) : undefined}>
                                    {columns.map((column) => (
                                        <td key={column.key} className={`${column.num ? 'num' : ''} ${column.pin ? 'pin' : ''} ${column.className ?? ''}`}>{column.cell(row)}</td>
                                    ))}
                                </tr>
                            ))}
                    </tbody>
                </table>
            </div>
            {footer}
        </>
    );
}

/** The name in a clickable row. It has no handler: its click reaches the row. */
export const RowButton = ({ children }) => (
    <button type="button" className="max-w-full truncate rounded-sm text-left text-sm font-medium text-fg">{children}</button>
);

/** Previous and next for a list paged with usePagination. */
export function Pager({ page, pages, from, to, total, setPage }) {
    if (total === 0) return null;
    return (
        <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm text-fg-2">
            <p className="tabular-nums">{from.toLocaleString('en-IN')} to {to.toLocaleString('en-IN')} of {total.toLocaleString('en-IN')}</p>
            {pages > 1 && (
                <div className="flex items-center gap-2">
                    <button type="button" className="btn btn-default btn-sm" disabled={page === 1} onClick={() => setPage(page - 1)}>
                        <ChevronLeft /> Previous
                    </button>
                    <span className="px-1 tabular-nums">Page {page} of {pages}</span>
                    <button type="button" className="btn btn-default btn-sm" disabled={page === pages} onClick={() => setPage(page + 1)}>
                        Next <ChevronRight />
                    </button>
                </div>
            )}
        </nav>
    );
}
