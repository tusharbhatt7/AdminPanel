import React, { useState, useEffect } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { Star } from 'lucide-react';
import {
    Banner, DataTable, DateCell, Empty, LoadError, PageHeader, Pager, Plate, Private, Stat, StatGrid,
} from '../components/ui';
import { formatDateTime } from '../lib/rideStatus';
import { usePagination } from '../lib/usePagination';

const ratingTone = (rating) => (rating >= 4 ? 'pill-ok' : rating >= 3 ? 'pill-warn' : 'pill-danger');

const Rating = ({ value }) => (
    <span className={`pill pill-tag ${ratingTone(value)}`}><Star className="size-3 fill-current" aria-hidden="true" /> {value}</span>
);

const Feedback = ({ review }) => {
    const text = review.feedback?.trim();
    return text
        ? <p className="max-w-[60ch] whitespace-pre-wrap">{text}</p>
        : <span className="text-fg-3">No comment left</span>;
};

const fare = (review) => (review.fareAmount ?? null) === null ? <span className="text-fg-3">Not recorded</span> : `₹${review.fareAmount}`;

const COLUMNS = [
    { key: 'rating', header: 'Rating', cell: (r) => <Rating value={r.rating} /> },
    { key: 'driver', header: 'Driver', cell: (r) => <Private value={r.driverName} /> },
    { key: 'vehicle', header: 'Vehicle', cell: (r) => <Plate value={r.vehicleNumber} missing="Not recorded" /> },
    { key: 'feedback', header: 'Feedback', cell: (r) => <Feedback review={r} /> },
    { key: 'fare', header: 'Fare', num: true, cell: fare },
    { key: 'when', header: 'When', cell: (r) => <DateCell value={r.timestamp} /> },
];

export default function Reviews() {
    const [state, setState] = useState({ status: 'loading', rows: [] });
    const [maxRating, setMaxRating] = useState(0);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const snap = await getDocs(collection(db, 'ratings'));
                const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
                    .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
                if (!cancelled) setState({ status: 'ok', rows });
            } catch (error) {
                console.error('Reviews failed:', error);
                if (!cancelled) setState({ status: 'error', rows: [], error });
            }
        })();
        return () => { cancelled = true; };
    }, []);

    const loading = state.status === 'loading';
    const rows = maxRating ? state.rows.filter((r) => r.rating <= maxRating) : state.rows;
    const page = usePagination(rows, { resetKey: maxRating });
    const avg = state.rows.length
        ? (state.rows.reduce((a, r) => a + (r.rating || 0), 0) / state.rows.length).toFixed(2)
        : null;
    const withFeedback = state.rows.filter((r) => r.feedback && r.feedback.trim()).length;
    const low = state.rows.filter((r) => r.rating <= 2).length;

    return (
        <div className="flex flex-col gap-5">
            <PageHeader title="Reviews">Post-ride ratings and issue reports.</PageHeader>

            {state.status === 'error' ? <LoadError error={state.error} what="Reviews" /> : (
                <>
                    <StatGrid>
                        <Stat label="Total reviews" loading={loading} value={state.rows.length.toLocaleString('en-IN')} />
                        <Stat label="Average rating" loading={loading} value={avg ?? 'None'} note={avg && 'Out of 5'} />
                        <Stat label="With written feedback" loading={loading} value={withFeedback.toLocaleString('en-IN')} />
                        <Stat label="Low ratings" loading={loading} value={low.toLocaleString('en-IN')} note="2 stars and below" />
                    </StatGrid>

                    <section className="card overflow-hidden">
                        <div className="flex flex-wrap items-center gap-2.5 border-b border-line p-3 sm:px-4">
                            <select aria-label="Show" value={maxRating} onChange={(e) => setMaxRating(Number(e.target.value))} className="field w-auto max-sm:w-full">
                                <option value={0}>All reviews</option>
                                <option value={2}>2 stars and below</option>
                                <option value={3}>3 stars and below</option>
                            </select>
                            {!loading && (
                                <p className="ml-auto text-sm text-fg-2 max-sm:w-full">
                                    <span className="font-semibold text-fg tabular-nums">{rows.length.toLocaleString('en-IN')}</span> {rows.length === 1 ? 'review' : 'reviews'}
                                </p>
                            )}
                        </div>
                        <DataTable
                            label="Reviews" columns={COLUMNS} rows={page.rows} loading={loading} minWidth="44rem"
                            empty={<Empty icon={Star} title={maxRating ? 'No reviews that low' : 'No reviews yet'} />} footer={<Pager {...page} />}
                            card={(r) => (
                                <div className="flex flex-col gap-2 text-sm">
                                    <div className="flex items-start justify-between gap-3">
                                        <p className="flex flex-wrap items-center gap-2 font-medium text-fg"><Private value={r.driverName} /> <Plate value={r.vehicleNumber} /></p>
                                        <Rating value={r.rating} />
                                    </div>
                                    <Feedback review={r} />
                                    <p className="text-xs text-fg-3">{(r.fareAmount ?? null) !== null && `₹${r.fareAmount}, `}{formatDateTime(r.timestamp)}</p>
                                </div>
                            )}
                        />
                    </section>

                    {withFeedback === 0 && state.rows.length > 0 && (
                        <Banner tone="neutral">
                            Every review has an empty feedback field and an empty issues list. The rider app appears not to
                            collect them, so there is nothing for a safety workflow to act on yet.
                        </Banner>
                    )}
                </>
            )}
        </div>
    );
}
