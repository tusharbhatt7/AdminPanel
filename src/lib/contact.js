import { looksEncrypted } from './pii';

/**
 * Work out whether a stored phone value can be dialled.
 *
 * Driver phones are encrypted by the driver app and this panel holds no key, so
 * "there is a number but we cannot read it" is a real state, and a different
 * one from "there is no number". Callers show which it is.
 */
export const dialable = (value) => {
    if (value === null || value === undefined || value === '') return { state: 'missing', number: null };
    const text = String(value).trim();
    if (looksEncrypted(text)) return { state: 'encrypted', number: null };
    const number = text.replace(/[^\d+]/g, '');
    return number.replace(/\D/g, '').length >= 3
        ? { state: 'ok', number }
        : { state: 'missing', number: null };
};

/**
 * The URL if it is a web address, otherwise null.
 *
 * These links come from documents the apps write, so a javascript: address
 * would run in an admin's signed-in session the moment they clicked it.
 */
export const safeUrl = (value) => {
    if (typeof value !== 'string') return null;
    try {
        const url = new URL(value);
        return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
    } catch {
        return null;
    }
};

/** Coordinates as numbers, or null when location was denied. */
export const coordsOf = (record) => {
    const { latitude, longitude } = record ?? {};
    if (latitude === null || latitude === undefined || latitude === '') return null;
    if (longitude === null || longitude === undefined || longitude === '') return null;
    const lat = Number(latitude);
    const lng = Number(longitude);
    return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
};
