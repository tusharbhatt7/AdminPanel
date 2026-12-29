import React from 'react';
import { Phone, PhoneOff } from 'lucide-react';
import { dialable } from '../lib/contact';

const SIZE = { md: '', lg: 'btn-lg' };

/**
 * Dial someone. When the number cannot be dialled the button stays in place,
 * disabled, and says why: an absent button reads as a bug, and "encrypted" and
 * "not on file" send the operator to different places.
 */
export default function CallButton({ who, phone, loading = false, primary = false, size = 'md' }) {
    const { state, number } = dialable(phone);

    if (loading || state !== 'ok') {
        const Icon = loading ? Phone : PhoneOff;
        return (
            <button
                type="button" disabled className={`btn btn-default ${SIZE[size]}`}
                title={loading ? undefined : state === 'encrypted'
                    ? 'The number is stored encrypted and this panel has no key to read it.'
                    : 'No phone number on this record.'}
            >
                <Icon /> Call {who}{loading ? '…' : state === 'encrypted' ? ': number encrypted' : ': no number'}
            </button>
        );
    }
    return (
        <a href={`tel:${number}`} className={`btn ${primary ? 'btn-primary' : 'btn-default'} ${SIZE[size]}`}>
            <Phone /> Call {who} <span className="tabular-nums">{number}</span>
        </a>
    );
}
