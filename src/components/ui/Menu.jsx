import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useOverlay } from '../../lib/useOverlay';

const GAP = 6;
const EDGE = 8;

function MenuPanel({ at, label, className, onClose, children }) {
    const ref = useOverlay(onClose);

    // It is placed once, against the button. If the page moves underneath it,
    // closing is clearer than letting it float away from what opened it.
    useEffect(() => {
        const onScroll = (event) => { if (!ref.current?.contains(event.target)) onClose(); };
        window.addEventListener('scroll', onScroll, true);
        window.addEventListener('resize', onClose);
        return () => {
            window.removeEventListener('scroll', onScroll, true);
            window.removeEventListener('resize', onClose);
        };
    }, [onClose, ref]);

    const onKeyDown = (event) => {
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        const items = [...ref.current.querySelectorAll('a[href], button:not([disabled])')];
        if (!items.length) return;
        event.preventDefault();
        const i = items.indexOf(document.activeElement);
        const next = {
            ArrowDown: (i + 1) % items.length,
            ArrowUp: (i <= 0 ? items.length : i) - 1,
            Home: 0,
            End: items.length - 1,
        }[event.key];
        items[next].focus();
    };

    return createPortal(
        // Clicks stop here: React would otherwise carry them up to a clickable
        // table row that this menu was opened from.
        <div className="fixed inset-0 z-50" onClick={(e) => { e.stopPropagation(); onClose(); }}>
            <div
                ref={ref} role="dialog" aria-label={label} tabIndex={-1} onKeyDown={onKeyDown}
                onClick={(e) => e.stopPropagation()}
                className={`menu dialog absolute max-h-[70dvh] overflow-y-auto outline-none ${className}`}
                style={at}
            >
                {children}
            </div>
        </div>,
        document.body,
    );
}

/**
 * A button that opens a small panel of choices next to itself.
 *
 * `trigger` receives the props its button needs. `children` is a function given
 * a `close` callback, so that a choice can close the menu after acting.
 */
export default function Menu({ label, trigger, className = '', children }) {
    const buttonRef = useRef(null);
    const [at, setAt] = useState(null);
    const [close] = useState(() => () => setAt(null));

    const open = (event) => {
        event.stopPropagation();
        const box = buttonRef.current.getBoundingClientRect();
        const right = Math.max(EDGE, window.innerWidth - box.right);
        const below = window.innerHeight - box.bottom;
        setAt(below < 260 && box.top > below
            ? { right, bottom: window.innerHeight - box.top + GAP }
            : { right, top: box.bottom + GAP });
    };

    return (
        <>
            {trigger({ ref: buttonRef, type: 'button', onClick: open, 'aria-haspopup': 'dialog', 'aria-expanded': !!at })}
            {at && <MenuPanel at={at} label={label} className={className} onClose={close}>{children(close)}</MenuPanel>}
        </>
    );
}
