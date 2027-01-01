import React, { useState, useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar, { MobileNav } from './Sidebar';
import TopNav from './TopNav';
import { listenToPendingDrivers } from '../services/driverService';
import { listenToWorklist } from '../services/worklistService';
import CommandPalette from './CommandPalette';
import { useAuth } from '../lib/useAuth';
import { useMediaQuery } from '../lib/useMediaQuery';
import { SosProvider } from '../context/SosContext';
import { useSos } from '../context/sosContextObject';

const RAIL_KEY = 'fc-rail';

/** 'open' or 'collapsed', as this person last left it. Null if they never touched it. */
const readRail = () => {
    try { return localStorage.getItem(RAIL_KEY); } catch { return null; }
};

export default function Layout() {
    return <SosProvider><Shell /></SosProvider>;
}

function Shell() {
    const { user: currentUser, profile, role, can, actor } = useAuth();
    const { alerts: sosAlerts } = useSos();
    const { pathname } = useLocation();
    const wide = useMediaQuery('(min-width: 1024px)');
    const roomy = useMediaQuery('(min-width: 1180px)');
    const mainRef = useRef(null);

    const [menuOpen, setMenuOpen] = useState(false);
    const [rail, setRail] = useState(readRail);
    const [paletteOpen, setPaletteOpen] = useState(false);
    const [pendingDrivers, setPendingDrivers] = useState([]);
    const [period, setPeriod] = useState(30);
    const [worklist, setWorklist] = useState({});

    // Live, so an approval anywhere in the panel clears the badge immediately.
    useEffect(() => listenToPendingDrivers(setPendingDrivers), []);

    // Each counter arrives on its own, so the patch is merged rather than
    // replaced — otherwise the last listener to fire would wipe the others.
    useEffect(() => listenToWorklist((patch) => setWorklist((prev) => ({ ...prev, ...patch })), can), [can]);

    // The page scrolls inside <main>, so the browser does not reset it.
    useEffect(() => { mainRef.current?.scrollTo(0, 0); }, [pathname]);

    // Until someone chooses, a small laptop starts narrow so its tables fit.
    const collapsed = rail ? rail === 'collapsed' : !roomy;

    const toggleNav = () => {
        if (!wide) { setMenuOpen(true); return; }
        const next = collapsed ? 'open' : 'collapsed';
        setRail(next);
        try { localStorage.setItem(RAIL_KEY, next); } catch { /* lasts for this visit */ }
    };

    const nav = { can, actor, profile, currentUser, role, worklist: { ...worklist, activeSos: sosAlerts.length } };

    return (
        <div className="canvas flex h-dvh overflow-hidden">
            <a href="#main" className="btn btn-primary fixed top-2 left-2 z-[70] -translate-y-20 focus:translate-y-0">Skip to content</a>
            <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />

            {wide
                ? <Sidebar {...nav} collapsed={collapsed} />
                : menuOpen && <MobileNav {...nav} onClose={() => setMenuOpen(false)} />}

            <div className="flex min-w-0 flex-1 flex-col">
                <TopNav
                    onToggleNav={toggleNav}
                    navExpanded={wide ? !collapsed : menuOpen}
                    onOpenPalette={() => setPaletteOpen(true)}
                    currentUser={currentUser}
                    profile={profile}
                    role={role}
                    actor={actor}
                    pendingDrivers={pendingDrivers}
                />
                <main ref={mainRef} id="main" tabIndex={-1} className="flex-1 overflow-y-auto pt-4 pb-10 outline-none lg:pt-6">
                    {/* Clipped sideways, because the head of a page is drawn out to both edges. */}
                    <div className="overflow-x-clip px-4 sm:px-6 lg:px-8">
                        <div className="mx-auto w-full max-w-[100rem]">
                            <Outlet context={{ period, setPeriod, currentUser, profile, role, actor, pendingDrivers }} />
                        </div>
                    </div>
                </main>
            </div>
        </div>
    );
}
