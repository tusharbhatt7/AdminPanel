import { useEffect, useRef, useState } from 'react';

const FOCUSABLE = [
    'a[href]', 'button:not([disabled])', 'input:not([disabled])', 'select:not([disabled])',
    'textarea:not([disabled])', '[tabindex]:not([tabindex="-1"])',
].join(',');

// Overlays stack: a dialog can open over a drawer, and the SOS alarm over
// either. Only the newest one answers the keyboard, or one Escape would close
// everything at once.
const stack = [];

/**
 * Keyboard behaviour shared by every drawer and dialog: focus moves in, Tab
 * stays in, Escape closes, and focus returns to whatever opened it.
 *
 * Call it from a component that is mounted only while it is open. Leave
 * `onClose` out for an overlay that must be answered rather than dismissed.
 */
export function useOverlay(onClose) {
    const ref = useRef(null);
    const closeRef = useRef(onClose);
    // Read on the first render, before an autoFocus inside the overlay moves it.
    const [opener] = useState(() => document.activeElement);
    // The field that focused itself with autoFocus, if there is one. Kept so
    // that a second run of the effect (StrictMode) goes back to it.
    const landing = useRef(null);

    useEffect(() => { closeRef.current = onClose; }, [onClose]);

    useEffect(() => {
        const node = ref.current;
        const entry = {};
        stack.push(entry);

        if (node?.contains(document.activeElement)) landing.current = document.activeElement;
        else (landing.current ?? node)?.focus({ preventScroll: true });

        const onKeyDown = (event) => {
            if (stack[stack.length - 1] !== entry) return;

            if (event.key === 'Escape' && closeRef.current) {
                event.preventDefault();
                closeRef.current();
                return;
            }
            if (event.key !== 'Tab' || !node) return;

            const items = [...node.querySelectorAll(FOCUSABLE)].filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0);
            if (!items.length) { event.preventDefault(); return; }
            const first = items[0];
            const last = items[items.length - 1];
            const inside = node.contains(document.activeElement);

            if (event.shiftKey && (!inside || document.activeElement === first || document.activeElement === node)) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && (!inside || document.activeElement === last)) {
                event.preventDefault();
                first.focus();
            }
        };

        document.addEventListener('keydown', onKeyDown);
        return () => {
            stack.splice(stack.indexOf(entry), 1);
            document.removeEventListener('keydown', onKeyDown);
            if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
        };
    }, [opener]);

    return ref;
}
