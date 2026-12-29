import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Search, Bell, ChevronDown, Menu as MenuIcon, PanelLeft, Sun, Moon, LogOut, CheckCircle2 } from 'lucide-react';
import BrandMark from './Brand';
import { Avatar, Menu } from './ui';
import { logout } from '../services/authService';
import { getTheme, applyTheme } from '../lib/theme';
import { plainOrNull } from '../lib/pii';
import { ROLE_LABELS } from '../lib/roles';

const SHORTCUT = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K';

const ICON_BUTTON = 'btn btn-ghost btn-icon [&>svg]:size-[1.125rem]';

export default function TopNav({ onToggleNav, navExpanded, onOpenPalette, currentUser, profile, role, actor, pendingDrivers = [] }) {
    const navigate = useNavigate();
    const [theme, setThemeState] = useState(getTheme);

    const toggleTheme = () => {
        const next = theme === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        setThemeState(next);
    };

    const signOut = async () => {
        try {
            await logout(actor);
            toast.success('Signed out');
        } catch (error) {
            toast.error('Could not sign you out');
            console.error(error);
        }
    };

    const name = profile?.name || currentUser?.email?.split('@')[0] || 'Admin';
    const roleName = ROLE_LABELS[role] || 'No role';
    const themeLabel = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
    const ThemeIcon = theme === 'dark' ? Sun : Moon;

    return (
        <header className="flex h-[3.75rem] shrink-0 items-center gap-2 border-b border-line bg-surface px-2 sm:gap-3 sm:px-4 lg:pr-6">
            <button
                type="button" onClick={onToggleNav} aria-expanded={navExpanded}
                aria-label={navExpanded ? 'Hide navigation' : 'Show navigation'} className={ICON_BUTTON}
            >
                <MenuIcon className="lg:hidden" />
                <PanelLeft className="max-lg:hidden" />
            </button>

            <div className="mr-auto flex items-center gap-2.5 sm:hidden">
                <BrandMark size={28} />
                <span className="text-md font-semibold">FirstCabs</span>
            </div>

            {/* Enter filters the ride list. ⌘K opens the palette, which resolves
                a pasted id, phone or plate to the record itself. */}
            <div className="relative hidden max-w-[27.5rem] flex-1 sm:block">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-3" aria-hidden="true" />
                <input
                    id="global-search" type="search" placeholder="Search rides" aria-label="Search rides" autoComplete="off"
                    onKeyDown={(e) => {
                        const q = e.currentTarget.value.trim();
                        if (e.key === 'Enter' && q) navigate(`/rides?q=${encodeURIComponent(q)}`);
                    }}
                    className="field pr-20 pl-9"
                />
                <button
                    type="button" onClick={onOpenPalette} aria-label="Jump to a page or a record" title="Jump to a page or a record"
                    className="tap absolute top-1/2 right-1.5 h-6 -translate-y-1/2 rounded-md border border-line-strong bg-raised px-1.5 text-2xs font-medium text-fg-2 hover:text-fg"
                >
                    {SHORTCUT}
                </button>
            </div>

            <div className="flex items-center gap-0.5 sm:ml-auto sm:gap-1">
                <button type="button" onClick={onOpenPalette} aria-label="Search" className={`${ICON_BUTTON} sm:hidden`}><Search /></button>

                <button type="button" onClick={toggleTheme} title={themeLabel} aria-label={themeLabel} className={`${ICON_BUTTON} max-sm:hidden`}>
                    <ThemeIcon />
                </button>

                <Menu
                    label="Drivers waiting for approval" className="w-80 max-w-[calc(100vw-1rem)]"
                    trigger={(props) => (
                        <button
                            {...props} className={`${ICON_BUTTON} relative`} title="Drivers waiting for approval"
                            aria-label={`${pendingDrivers.length} ${pendingDrivers.length === 1 ? 'driver' : 'drivers'} waiting for approval`}
                        >
                            <Bell />
                            {pendingDrivers.length > 0 && (
                                <span className="absolute top-0.5 right-0 min-w-4 rounded-full bg-alarm px-1 text-center text-[0.65625rem] leading-4 font-semibold text-white tabular-nums">
                                    {pendingDrivers.length > 99 ? '99+' : pendingDrivers.length}
                                </span>
                            )}
                        </button>
                    )}
                >
                    {(close) => (
                        <>
                            <p className="flex items-center justify-between gap-2 px-2.5 pt-2 pb-1.5 text-sm font-semibold">
                                Waiting for approval
                                {pendingDrivers.length > 0 && <span className="font-normal text-fg-3 tabular-nums">{pendingDrivers.length}</span>}
                            </p>
                            {pendingDrivers.length === 0 ? (
                                <p className="flex items-center gap-2 px-2.5 pt-1 pb-3 text-sm text-fg-2">
                                    <CheckCircle2 className="size-4 text-ok" /> No drivers are waiting.
                                </p>
                            ) : pendingDrivers.map((driver) => (
                                <button
                                    key={driver.id} type="button" className="menu-item"
                                    onClick={() => { close(); navigate('/drivers', { state: { selectedDriverId: driver.id } }); }}
                                >
                                    <Avatar name={plainOrNull(driver.name)} size={32} />
                                    <span className="min-w-0">
                                        <span className="block truncate font-medium">{plainOrNull(driver.name) || plainOrNull(driver.email) || 'Unknown driver'}</span>
                                        <span className="block text-xs text-fg-3">Documents to review</span>
                                    </span>
                                </button>
                            ))}
                        </>
                    )}
                </Menu>

                <Menu
                    label="Your account" className="w-60"
                    trigger={(props) => (
                        <button
                            {...props} aria-label={`Your account, ${name}`}
                            className="flex h-11 items-center gap-2.5 rounded-lg px-1.5 text-left hover:bg-raised sm:ml-1 sm:px-2"
                        >
                            <Avatar name={name} size={32} className="bg-brand-soft text-brand-ink" />
                            <span className="hidden max-w-40 md:block">
                                <span className="block truncate text-sm leading-[1.125rem] font-medium">{name}</span>
                                <span className="block truncate text-xs leading-4 text-fg-3">{roleName}</span>
                            </span>
                            <ChevronDown className="hidden size-4 text-fg-3 md:block" />
                        </button>
                    )}
                >
                    {(close) => (
                        <>
                            <div className="border-b border-line px-2.5 pt-1.5 pb-2.5">
                                <p className="truncate text-sm font-medium">{name}</p>
                                <p className="truncate text-xs text-fg-3">{currentUser?.email}</p>
                                <p className="text-xs text-fg-3">{roleName}</p>
                            </div>
                            <div className="pt-1">
                                <button type="button" className="menu-item" onClick={() => { toggleTheme(); close(); }}><ThemeIcon /> {themeLabel}</button>
                                <button type="button" className="menu-item" onClick={() => { close(); signOut(); }}><LogOut /> Sign out</button>
                            </div>
                        </>
                    )}
                </Menu>
            </div>
        </header>
    );
}
