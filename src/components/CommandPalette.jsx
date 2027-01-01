import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
    Search, CornerDownLeft, Car, User, Route as RouteIcon, Lock, LayoutDashboard, Radio, CreditCard, Wallet, Star,
    BarChart3, Siren, CarFront, Ban, MessageSquareWarning, BatteryLow, Settings, UserCog, ScrollText, Users, MonitorPlay,
} from 'lucide-react';
import { Spinner } from './ui';
import { globalSearch } from '../services/searchService';
import { useAuth } from '../lib/useAuth';
import { useOverlay } from '../lib/useOverlay';
import { PERMISSIONS } from '../lib/roles';

/**
 * ⌘K / Ctrl-K: jump to a page, or paste a ride id, phone number or plate and
 * go straight to the record.
 *
 * Mounted once in the layout, so it is reachable from every screen without
 * each page having to know about it.
 */

const PAGES = [
    { path: '/dashboard', name: 'Dashboard', icon: LayoutDashboard },
    { path: '/live', name: 'Active rides', icon: Radio, permission: PERMISSIONS.RIDES_READ },
    { path: '/rides', name: 'All rides', icon: RouteIcon },
    { path: '/rides?status=active', name: 'Rides, active', icon: RouteIcon },
    { path: '/rides?status=cancelled', name: 'Rides, cancelled', icon: RouteIcon },
    { path: '/drivers', name: 'Drivers', icon: Car },
    { path: '/customers', name: 'Customers', icon: Users },
    { path: '/payments', name: 'Payments', icon: CreditCard },
    { path: '/wallets', name: 'Driver wallets', icon: Wallet, permission: PERMISSIONS.WALLETS_READ },
    { path: '/wallets?tab=withdrawals', name: 'Wallets, withdrawals', icon: Wallet, permission: PERMISSIONS.WALLETS_READ },
    { path: '/wallets?tab=review', name: 'Wallets, needs review', icon: Wallet, permission: PERMISSIONS.WALLETS_READ },
    { path: '/reviews', name: 'Reviews', icon: Star },
    { path: '/analytics', name: 'Analytics', icon: BarChart3 },
    { path: '/advertisements', name: 'Advertisements', icon: MonitorPlay },
    { path: '/safety', name: 'SOS alerts', icon: Siren, permission: PERMISSIONS.SAFETY_MANAGE },
    { path: '/accidents', name: 'Accident reports', icon: CarFront, permission: PERMISSIONS.SAFETY_MANAGE },
    { path: '/cancel-requests', name: 'Driver cancel requests', icon: Ban, permission: PERMISSIONS.SAFETY_MANAGE },
    { path: '/complaints', name: 'Complaints', icon: MessageSquareWarning, permission: PERMISSIONS.COMPLAINTS_MANAGE },
    { path: '/low-balance', name: 'Low balance drivers', icon: BatteryLow, permission: PERMISSIONS.WALLETS_WRITE },
    { path: '/settings', name: 'Settings, commission and wallet', icon: Settings, permission: PERMISSIONS.SETTINGS_MANAGE },
    { path: '/settings?tab=support', name: 'Settings, support contacts', icon: Settings, permission: PERMISSIONS.SETTINGS_MANAGE },
    { path: '/users', name: 'Users and roles', icon: UserCog, permission: PERMISSIONS.USERS_READ },
    { path: '/audit', name: 'Audit log', icon: ScrollText, permission: PERMISSIONS.AUDIT_READ },
];

const KIND_ICON = { ride: RouteIcon, driver: Car, customer: User };
const KIND_LABEL = { ride: 'Ride', driver: 'Driver', customer: 'Customer' };
const NOTHING = { results: [], encryptedFields: 0, truncated: false };

export default function CommandPalette({ open, onOpenChange }) {
    useEffect(() => {
        const onKey = (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                onOpenChange((was) => !was);
                return;
            }
            // "/" is the other muscle memory for search, but only when the
            // caret is not already in a field — otherwise it eats the
            // character someone is typing into a filter box.
            const tag = document.activeElement?.tagName;
            if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
                e.preventDefault();
                onOpenChange(true);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onOpenChange]);

    return open ? <Palette onClose={() => onOpenChange(false)} /> : null;
}

function Palette({ onClose }) {
    const navigate = useNavigate();
    const { can } = useAuth();
    const ref = useOverlay(onClose);

    const [q, setQ] = useState('');
    const [records, setRecords] = useState(NOTHING);
    const [searching, setSearching] = useState(false);
    const [cursor, setCursor] = useState(0);

    const type = (value) => {
        setQ(value);
        setCursor(0);
        setRecords(NOTHING);
        setSearching(value.trim().length >= 2);
    };

    // Debounced, because each search can touch three collections. Typing stays
    // responsive and a fast typist issues one query, not eight.
    useEffect(() => {
        if (q.trim().length < 2) return undefined;
        let cancelled = false;
        const id = setTimeout(async () => {
            try {
                const found = await globalSearch(q);
                if (!cancelled) setRecords(found);
            } catch (error) {
                console.error('Search failed:', error);
            } finally {
                if (!cancelled) setSearching(false);
            }
        }, 220);
        return () => { cancelled = true; clearTimeout(id); };
    }, [q]);

    const rows = useMemo(() => {
        const text = q.trim();
        const needle = text.toLowerCase();
        return [
            ...PAGES
                .filter((p) => !p.permission || can(p.permission))
                .filter((p) => !needle || p.name.toLowerCase().includes(needle))
                .map((p) => ({ group: 'Pages', path: p.path, title: p.name, icon: p.icon })),
            ...records.results.map((r) => ({
                group: 'Records', path: r.path, title: r.title, subtitle: r.subtitle,
                detail: r.detail, kind: r.kind, icon: KIND_ICON[r.kind] ?? RouteIcon,
            })),
            ...(text ? [{ group: 'Search', path: `/rides?q=${encodeURIComponent(text)}`, title: `Search all rides for “${text}”`, icon: Search }] : []),
        ];
    }, [q, can, records.results]);

    const go = useCallback((row) => { if (row) { onClose(); navigate(row.path); } }, [navigate, onClose]);

    const move = (to) => {
        setCursor(to);
        document.getElementById(`palette-${to}`)?.scrollIntoView({ block: 'nearest' });
    };

    const onKeyDown = (e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); move(Math.min(cursor + 1, rows.length - 1)); }
        if (e.key === 'ArrowUp') { e.preventDefault(); move(Math.max(cursor - 1, 0)); }
        if (e.key === 'Enter') { e.preventDefault(); go(rows[cursor]); }
    };

    return createPortal(
        <div className="fixed inset-0 z-[60] flex items-start justify-center p-3 pt-[8dvh] sm:p-4 sm:pt-[12dvh]">
            <div className="scrim" onClick={onClose} />
            <div
                ref={ref} role="dialog" aria-modal="true" aria-label="Jump to a page or a record" tabIndex={-1}
                className="dialog relative flex max-h-[80dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-line bg-(--c-menu) text-fg shadow-pop backdrop-blur-xl backdrop-saturate-150 outline-none"
            >
                <div className="flex shrink-0 items-center gap-3 border-b border-line px-4">
                    <Search className="size-[1.125rem] shrink-0 text-fg-3" aria-hidden="true" />
                    <input
                        autoFocus value={q} onChange={(e) => type(e.target.value)} onKeyDown={onKeyDown}
                        placeholder="Page name, ride ID, phone or plate" aria-label="Page name, ride ID, phone or plate"
                        role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={rows.length ? `palette-${cursor}` : undefined}
                        className="h-13 min-w-0 flex-1 bg-transparent text-base text-fg outline-none pointer-coarse:text-[1rem]"
                    />
                    {searching && <Spinner className="text-fg-3" />}
                </div>

                <div id="palette-list" role="listbox" aria-label="Results" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
                    {rows.map((row, i) => {
                        const Icon = row.icon;
                        const heads = rows[i - 1]?.group !== row.group && row.group !== 'Search';
                        return (
                            <React.Fragment key={`${row.group}-${row.path}-${i}`}>
                                {heads && <p className="px-2.5 pt-2 pb-1 text-xs text-fg-3">{row.group}</p>}
                                <button
                                    id={`palette-${i}`} type="button" role="option" aria-selected={i === cursor} tabIndex={-1}
                                    data-active={i === cursor} onMouseMove={() => setCursor(i)} onClick={() => go(row)}
                                    className="menu-item"
                                >
                                    <Icon />
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate font-medium">{row.title}</span>
                                        {row.subtitle && <span className="block truncate text-xs text-fg-3">{row.subtitle}</span>}
                                        {row.detail && <span className="block truncate text-xs text-fg-3">{row.detail}</span>}
                                    </span>
                                    {row.kind && <span className="pill pill-tag pill-neutral">{KIND_LABEL[row.kind]}</span>}
                                    <CornerDownLeft className={i === cursor ? '' : 'invisible'} />
                                </button>
                            </React.Fragment>
                        );
                    })}
                </div>

                {/* Both of these are the difference between "no match" and "not
                    in the window I looked at", which are very different answers. */}
                {(records.encryptedFields > 0 || records.truncated) && (
                    <p className="flex shrink-0 items-start gap-2 border-t border-line bg-raised px-4 py-2.5 text-xs text-fg-2">
                        <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                        <span>
                            {records.encryptedFields > 0 && <>Some phone and vehicle numbers are encrypted and cannot be matched. </>}
                            {records.truncated && <>Only the most recent records were searched, not the full history.</>}
                        </span>
                    </p>
                )}
            </div>
        </div>,
        document.body,
    );
}
