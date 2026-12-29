import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
    LayoutDashboard, Route as RouteIcon, Car, Users, CreditCard, MessageSquareWarning,
    Star, BarChart3, TicketPercent, MonitorPlay, Truck, MapPin, Bell, Settings, LogOut, X,
    UserCog, ScrollText, Radio, Wallet, Siren, CarFront, Ban, BatteryLow, ChevronRight,
} from 'lucide-react';
import BrandMark from './Brand';
import { logout } from '../services/authService';
import { PERMISSIONS } from '../lib/roles';
import { useOverlay } from '../lib/useOverlay';

// Grouped, because seventeen flat items is a list to read rather than a place
// to navigate. `badge` names a worklist counter; a group only renders if the
// role can see something inside it.
//
// The four unbuilt modules sit in their own group at the bottom, folded away.
// They are real placeholders for collections that have never been created, and
// interleaving them taught people that half the navigation does nothing.
const NAV_GROUPS = [
    {
        title: 'Operations',
        items: [
            { path: '/dashboard', name: 'Dashboard', icon: LayoutDashboard },
            { path: '/live', name: 'Active rides', icon: Radio, permission: PERMISSIONS.RIDES_READ, badge: 'activeRides' },
            { path: '/rides', name: 'All rides', icon: RouteIcon },
            { path: '/drivers', name: 'Drivers', icon: Car, badge: 'pendingDrivers', badgeTone: 'warn' },
            { path: '/customers', name: 'Customers', icon: Users },
            { path: '/reviews', name: 'Reviews', icon: Star },
        ],
    },
    {
        title: 'Safety and support',
        items: [
            { path: '/safety', name: 'SOS alerts', icon: Siren, permission: PERMISSIONS.SAFETY_MANAGE, badge: 'activeSos', badgeTone: 'danger' },
            { path: '/accidents', name: 'Accident reports', icon: CarFront, permission: PERMISSIONS.SAFETY_MANAGE, badge: 'openAccidents', badgeTone: 'danger' },
            { path: '/cancel-requests', name: 'Cancel requests', icon: Ban, permission: PERMISSIONS.SAFETY_MANAGE, badge: 'cancelRequests', badgeTone: 'warn' },
            { path: '/complaints', name: 'Complaints', icon: MessageSquareWarning, permission: PERMISSIONS.COMPLAINTS_MANAGE, badge: 'openComplaints', badgeTone: 'warn' },
        ],
    },
    {
        title: 'Money',
        items: [
            { path: '/payments', name: 'Payments', icon: CreditCard },
            { path: '/wallets', name: 'Driver wallets', icon: Wallet, permission: PERMISSIONS.WALLETS_READ, badge: 'pendingWithdrawals', badgeTone: 'warn' },
            { path: '/low-balance', name: 'Low balance', icon: BatteryLow, permission: PERMISSIONS.WALLETS_WRITE, badge: 'lowBalanceDrivers', badgeTone: 'warn' },
            { path: '/analytics', name: 'Analytics', icon: BarChart3 },
        ],
    },
    {
        title: 'Administration',
        items: [
            { path: '/advertisements', name: 'Advertisements', icon: MonitorPlay },
            { path: '/settings', name: 'Settings', icon: Settings, permission: PERMISSIONS.SETTINGS_MANAGE },
            { path: '/users', name: 'Users and roles', icon: UserCog, permission: PERMISSIONS.USERS_READ },
            { path: '/audit', name: 'Audit log', icon: ScrollText, permission: PERMISSIONS.AUDIT_READ },
        ],
    },
    {
        title: 'Not built yet',
        folded: true,
        items: [
            { path: '/promotions', name: 'Promotions', icon: TicketPercent },
            { path: '/fleet', name: 'Fleet', icon: Truck },
            { path: '/zones', name: 'Cities and zones', icon: MapPin },
            { path: '/notifications', name: 'Notifications', icon: Bell },
        ],
    },
];

const BADGE = {
    quiet: 'bg-[#2b303b] text-[#dfe3ea]',
    warn: 'bg-[#3b2f0c] text-[#f8c945]',
    danger: 'bg-alarm text-white',
};
const BADGE_DOT = { quiet: 'bg-nav-fg-3', warn: 'bg-brand', danger: 'bg-alarm' };

const ROW = 'group relative flex w-full items-center rounded-lg text-sm font-medium transition-colors duration-100 pointer-coarse:min-h-11';

function NavItem({ item, count, muted, collapsed, onNavigate }) {
    const Icon = item.icon;
    // Zero is not shown: an empty queue should read as nothing to do, not as a
    // count.
    const badge = typeof count === 'number' && count > 0 ? (count > 99 ? '99+' : String(count)) : null;
    const tone = item.badgeTone ?? 'quiet';

    return (
        <NavLink
            to={item.path} onClick={onNavigate}
            aria-label={badge ? `${item.name}, ${badge}` : item.name}
            title={collapsed ? item.name : undefined}
            className={({ isActive }) => `${ROW} ${collapsed ? 'h-10 justify-center' : 'h-8 gap-3 px-2.5'} ${
                isActive ? 'bg-nav-2 text-white' : `${muted ? 'text-nav-fg-3' : 'text-nav-fg'} hover:bg-nav-hover hover:text-white`
            }`}
        >
            {({ isActive }) => (
                <>
                    <Icon className={`size-[1.0625rem] shrink-0 ${isActive ? 'text-brand' : 'text-nav-fg-3 group-hover:text-nav-fg'}`} strokeWidth={1.75} />
                    {!collapsed && <span className="truncate">{item.name}</span>}
                    {badge && (collapsed
                        ? <span className={`absolute top-1.5 right-2.5 size-2 rounded-full ring-2 ring-nav ${BADGE_DOT[tone]}`} />
                        : (
                            <span className={`ml-auto min-w-5 rounded-full px-1.5 text-center text-2xs leading-5 font-semibold tabular-nums ${BADGE[tone]}`}>
                                {badge}
                            </span>
                        ))}
                </>
            )}
        </NavLink>
    );
}

function Rail({ can, actor, worklist = {}, collapsed = false, onNavigate, onClose }) {
    const { pathname } = useLocation();
    const [unfolded, setUnfolded] = useState(false);
    const navRef = useRef(null);

    // On a short screen the list scrolls, and the page being shown may be below the fold.
    useEffect(() => {
        navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
    }, [pathname]);

    const handleLogout = async () => {
        try {
            await logout(actor);
            toast.success('Signed out');
        } catch (error) {
            toast.error('Could not sign you out');
            console.error(error);
        }
    };

    // Hiding a link is courtesy, not security — the route guard and the
    // Firestore rules are what actually refuse the access.
    const groups = NAV_GROUPS
        .map((group) => ({
            ...group,
            items: group.items.filter((item) => !item.permission || (can ? can(item.permission) : false)),
        }))
        .filter((group) => group.items.length > 0);

    return (
        // The rail is dark in both themes, so its focus ring is always yellow.
        <div className="flex h-full flex-col bg-nav text-nav-fg" style={{ '--c-ring': 'var(--c-brand)', '--c-line-strong': 'var(--c-nav-2)' }}>
            <div className={`flex h-[3.75rem] shrink-0 items-center ${collapsed ? 'justify-center' : 'gap-2.5 pr-3 pl-5'}`}>
                <BrandMark size={32} />
                {!collapsed && (
                    <p className="flex items-baseline gap-2 text-md font-semibold text-white">
                        FirstCabs <span className="text-xs font-normal text-nav-fg-3">Admin</span>
                    </p>
                )}
                {onClose && (
                    <button type="button" onClick={onClose} aria-label="Close navigation" className="ml-auto grid size-11 place-items-center rounded-lg text-nav-fg-3 hover:bg-nav-hover hover:text-white">
                        <X className="size-5" />
                    </button>
                )}
            </div>

            <nav
                ref={navRef} aria-label="Main"
                className={`flex flex-1 scroll-pb-8 flex-col overflow-y-auto overscroll-contain px-3 pt-1 pb-6 ${collapsed ? 'gap-2' : 'gap-3.5'}
                    [mask-image:linear-gradient(to_bottom,black_calc(100%-1.5rem),transparent)]`}
            >
                {groups.map((group) => {
                    // Folded, unless one of its own pages is the one on screen.
                    const open = !group.folded || unfolded || group.items.some((item) => pathname.startsWith(item.path));
                    if (collapsed && !open) return null;
                    return (
                        <div key={group.title} role="group" aria-label={group.title} className={`flex flex-col gap-0.5 ${collapsed ? 'border-t border-nav-line pt-2 first:border-t-0 first:pt-0' : ''}`}>
                            {!collapsed && (group.folded ? (
                                <button
                                    type="button" aria-expanded={open} onClick={() => setUnfolded((v) => !v)}
                                    className={`${ROW} h-8 gap-1.5 px-2.5 text-xs font-normal text-nav-fg-3 hover:text-nav-fg`}
                                >
                                    {group.title}
                                    <ChevronRight className={`size-3.5 transition-transform duration-150 ${open ? 'rotate-90' : ''}`} />
                                </button>
                            ) : (
                                <p className="px-2.5 pb-1 text-xs text-nav-fg-3">{group.title}</p>
                            ))}
                            {open && group.items.map((item) => (
                                <NavItem
                                    key={item.path} item={item} count={item.badge ? worklist[item.badge] : null}
                                    muted={group.folded} collapsed={collapsed} onNavigate={onNavigate}
                                />
                            ))}
                        </div>
                    );
                })}
            </nav>

            <div className="shrink-0 border-t border-nav-line p-3">
                <button
                    type="button" onClick={handleLogout} title={collapsed ? 'Sign out' : undefined} aria-label="Sign out"
                    className={`${ROW} text-nav-fg hover:bg-nav-hover hover:text-white ${collapsed ? 'h-10 justify-center' : 'h-9 gap-3 px-2.5'}`}
                >
                    <LogOut className="size-[1.0625rem] shrink-0 text-nav-fg-3" strokeWidth={1.75} />
                    {!collapsed && 'Sign out'}
                </button>
            </div>
        </div>
    );
}

/** The rail beside the page. Narrow, it keeps the icons and drops the words. */
export default function Sidebar({ collapsed, ...props }) {
    return (
        <aside className={`h-full shrink-0 ${collapsed ? 'w-[4.25rem]' : 'w-61'}`}>
            <Rail {...props} collapsed={collapsed} />
        </aside>
    );
}

/** The same rail over the page, on a phone or a small tablet. */
export function MobileNav({ onClose, ...props }) {
    const ref = useOverlay(onClose);
    return (
        <div className="fixed inset-0 z-40">
            <div className="scrim" onClick={onClose} />
            <aside ref={ref} role="dialog" aria-modal="true" aria-label="Navigation" tabIndex={-1} className="dialog absolute inset-y-0 left-0 w-[17.5rem] max-w-[85vw] shadow-pop outline-none">
                <Rail {...props} onNavigate={onClose} onClose={onClose} />
            </aside>
        </div>
    );
}
