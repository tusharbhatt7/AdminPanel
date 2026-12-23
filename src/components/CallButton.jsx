import React from 'react';
import { Phone, PhoneOff } from 'lucide-react';
import { dialable } from '../lib/contact';

/**
 * Dial someone. When the number cannot be dialled the button stays in place,
 * disabled, and says why: an absent button reads as a bug, and "encrypted" and
 * "not on file" send the operator to different places.
 */
export default function CallButton({ who, phone, loading = false, primary = false }) {
    const { state, number } = dialable(phone);

    if (loading) {
        return <button type="button" disabled className="btn btn-default btn-sm w-fit"><Phone className="w-3.5 h-3.5" /> Call {who}…</button>;
    }
    if (state !== 'ok') {
        return (
            <button
                type="button" disabled className="btn btn-default btn-sm w-fit"
                title={state === 'encrypted'
                    ? 'The number is stored encrypted and this panel has no key to read it.'
                    : 'No phone number on this record.'}
            >
                <PhoneOff className="w-3.5 h-3.5" /> Call {who}: {state === 'encrypted' ? 'number encrypted' : 'no number'}
            </button>
        );
    }
    return (
        <a href={`tel:${number}`} className={`btn btn-sm w-fit ${primary ? 'btn-primary' : 'btn-default'}`}>
            <Phone className="w-3.5 h-3.5" /> Call {who} <span className="font-mono">{number}</span>
        </a>
    );
}
