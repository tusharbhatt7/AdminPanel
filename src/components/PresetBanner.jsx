import React from 'react';
import { Link } from 'react-router-dom';
import { ListFilter, X } from 'lucide-react';
import { Banner } from './ui';

/**
 * Shown when a page was opened from a dashboard card. Without it the list looks
 * like the full collection with rows mysteriously missing.
 */
export default function PresetBanner({ label, description, count, onClear }) {
    return (
        <Banner
            tone="brand" icon={ListFilter}
            title={typeof count === 'number' ? `${label}: ${count.toLocaleString('en-IN')}` : label}
            action={(
                <>
                    <Link to="/dashboard" className="btn btn-ghost btn-sm">Back to dashboard</Link>
                    <button type="button" onClick={onClear} className="btn btn-default btn-sm"><X /> Clear filter</button>
                </>
            )}
        >
            {description}
        </Banner>
    );
}
