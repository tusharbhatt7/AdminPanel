import React, { useId } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useOverlay } from '../../lib/useOverlay';
import { Spinner } from './States';

const CloseButton = ({ onClose }) => (
    <button type="button" onClick={onClose} aria-label="Close" className="btn btn-ghost btn-icon -mt-1 -mr-2">
        <X />
    </button>
);

const DRAWER_WIDTH = { md: 'sm:max-w-[30rem]', lg: 'sm:max-w-[42.5rem]' };

/**
 * A record opened over the list it came from. Mount it only while it is open.
 *
 * `header` replaces the plain title; `title` is still needed, because it is
 * what a screen reader announces.
 */
export function Drawer({ title, header, tabs = null, footer = null, size = 'md', onClose, children }) {
    const ref = useOverlay(onClose);
    return createPortal(
        <div className="fixed inset-0 z-40">
            <div className="scrim" onClick={onClose} />
            <aside
                ref={ref} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
                className={`drawer absolute inset-y-0 right-0 flex w-full flex-col overflow-hidden bg-canvas shadow-pop outline-none sm:inset-y-2 sm:right-2 sm:rounded-2xl ${DRAWER_WIDTH[size]}`}
            >
                <header className={`frame streets dark shrink-0 px-4 pt-4 sm:px-6 sm:pt-5 ${tabs ? '' : 'pb-4 sm:pb-6'}`}>
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">{header ?? <h2 className="text-lg font-semibold text-fg">{title}</h2>}</div>
                        <CloseButton onClose={onClose} />
                    </div>
                    {tabs && <div className="-mx-4 mt-2 [&>*]:px-4 sm:-mx-6 sm:[&>*]:px-6">{tabs}</div>}
                </header>
                <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-4 sm:p-6">{children}</div>
                {footer && (
                    <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line bg-surface px-4 py-3 sm:px-6">
                        {footer}
                    </footer>
                )}
            </aside>
        </div>,
        document.body,
    );
}

const DIALOG_WIDTH = { sm: 'sm:max-w-[26rem]', md: 'sm:max-w-[34rem]' };

/**
 * A question in front of everything else. On a phone it sits at the bottom,
 * within reach of a thumb.
 *
 * Pass `onSubmit` to make it a form. Leave `onClose` out while work is running,
 * so it cannot be dismissed halfway.
 */
export function Dialog({ title, description, onClose, onSubmit, footer, size = 'sm', children }) {
    const ref = useOverlay(onClose);
    const id = useId();
    const Panel = onSubmit ? 'form' : 'div';
    return createPortal(
        <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto p-3 sm:items-center sm:p-6">
            <div className="scrim" onClick={onClose} />
            <Panel
                ref={ref} role="dialog" aria-modal="true" tabIndex={-1} onSubmit={onSubmit}
                aria-labelledby={`${id}-title`} aria-describedby={description ? `${id}-text` : undefined}
                className={`dialog relative my-auto w-full rounded-2xl border border-line bg-surface shadow-pop outline-none max-sm:mb-0 ${DIALOG_WIDTH[size]}`}
            >
                <div className="px-4 sm:px-6 pt-6">
                    <h2 id={`${id}-title`} className="text-lg font-semibold text-balance text-fg">{title}</h2>
                    {description && <div id={`${id}-text`} className="mt-1 text-fg-2 [&_strong]:font-semibold [&_strong]:text-fg">{description}</div>}
                </div>
                {children && <div className="flex flex-col gap-4 px-4 sm:px-6 pt-4">{children}</div>}
                <div className="flex flex-wrap justify-end gap-2 p-4 sm:p-6 max-sm:[&>.btn]:flex-1">{footer}</div>
            </Panel>
        </div>,
        document.body,
    );
}

/** One picture or video, as large as the screen allows, with an optional line about it. */
export function Lightbox({ src, alt, video = false, caption = null, onClose }) {
    const ref = useOverlay(onClose);
    const size = `${caption ? 'max-h-[76dvh]' : 'max-h-[86dvh]'} max-w-full rounded-lg`;
    return createPortal(
        <div ref={ref} role="dialog" aria-modal="true" aria-label={alt} tabIndex={-1} className="fixed inset-0 z-50 grid place-items-center p-4 outline-none sm:p-10">
            <div className="absolute inset-0 bg-black/80" onClick={onClose} />
            <div className="dialog relative flex max-w-full flex-col items-center gap-3">
                {video
                    ? <video src={src} aria-label={alt} controls autoPlay className={size} />
                    : <img src={src} alt={alt} className={`object-contain ${size}`} />}
                {caption && <div className="rounded-lg bg-surface px-4 py-2.5 text-sm text-fg-2">{caption}</div>}
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="btn btn-default btn-icon absolute top-4 right-4"><X /></button>
        </div>,
        document.body,
    );
}

/** "Are you sure?", with the button naming what will happen. */
export function ConfirmDialog({ title, children, confirmLabel, busyLabel = 'Working…', cancelLabel = 'Cancel', danger = false, busy = false, onConfirm, onClose }) {
    return (
        <Dialog
            title={title} description={children} onClose={busy ? undefined : onClose}
            footer={(
                <>
                    <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>{cancelLabel}</button>
                    <button type="button" className={`btn ${danger ? 'btn-alarm' : 'btn-primary'}`} onClick={onConfirm} disabled={busy}>
                        {busy && <Spinner />}{busy ? busyLabel : confirmLabel}
                    </button>
                </>
            )}
        />
    );
}
