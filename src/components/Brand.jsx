import React from 'react';
import { CarTaxiFront } from 'lucide-react';

/** The taxi mark. Sized by the caller, always black on yellow. */
export default function BrandMark({ size = 32 }) {
    return (
        <span
            aria-hidden="true" style={{ width: size, height: size, borderRadius: size * 0.28 }}
            className="grid shrink-0 place-items-center bg-brand text-brand-fg"
        >
            <CarTaxiFront style={{ width: size * 0.62, height: size * 0.62 }} strokeWidth={1.75} />
        </span>
    );
}
