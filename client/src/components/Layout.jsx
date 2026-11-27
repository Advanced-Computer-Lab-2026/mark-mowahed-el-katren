import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Outlet, useLocation } from "react-router-dom";
import useNavigationFocus from "../hooks/useNavigationFocus.js";
import NotificationBell from "./NotificationBell.jsx";
import Sidebar from "./Sidebar";
import { ConfirmProvider, LoadingState } from "./ui";
import { getDocumentTitle } from "./navigation.js";
import "./Layout.css";

// Must match the drawer breakpoint in Layout.css.
const MOBILE_QUERY = "(max-width: 860px)";
const COLLAPSED_KEY = "sidebar_collapsed";

function readCollapsed() {
    try {
        return localStorage.getItem(COLLAPSED_KEY) === "true";
    } catch {
        return false;
    }
}

function useIsMobile() {
    const [isMobile, setIsMobile] = useState(() => window.matchMedia(MOBILE_QUERY).matches);

    useEffect(() => {
        const media = window.matchMedia(MOBILE_QUERY);
        const update = () => setIsMobile(media.matches);
        media.addEventListener("change", update);
        return () => media.removeEventListener("change", update);
    }, []);

    return isMobile;
}

export default function Layout() {
    const location = useLocation();
    const mainRef = useRef(null);
    const isMobile = useIsMobile();
    // Mobile: the slide-in drawer. Desktop: the remembered collapsed state.
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [collapsed, setCollapsed] = useState(readCollapsed);
    const sidebarVisible = isMobile ? sidebarOpen : !collapsed;

    useEffect(() => setSidebarOpen(false), [location.pathname]);

    // A layout effect, so a page's own title (set by PageHeader in a normal effect) always wins.
    useLayoutEffect(() => {
        document.title = getDocumentTitle(location.pathname);
    }, [location.pathname]);

    useNavigationFocus(mainRef);

    // A new page rises in (motion.css). Only the path counts, so filters and tabs in the query don't
    // replay it, and the page itself is never remounted or wrapped (2026-11-27).
    useEffect(() => {
        const main = mainRef.current;
        if (!main) return undefined;
        main.classList.remove("page-enter");
        void main.offsetWidth; // restart the animation
        main.classList.add("page-enter");
        const timer = window.setTimeout(() => main.classList.remove("page-enter"), 400);
        return () => window.clearTimeout(timer);
    }, [location.pathname]);

    function toggleSidebar() {
        if (isMobile) {
            setSidebarOpen((open) => !open);
            return;
        }
        setCollapsed((current) => {
            const next = !current;
            try {
                localStorage.setItem(COLLAPSED_KEY, String(next));
            } catch {
                // Not remembered across reloads, but the toggle still works.
            }
            return next;
        });
    }

    const toggleLabel = sidebarVisible ? "Hide navigation" : "Show navigation";

    return (
        <div className={`layout-root ${collapsed ? "sidebar-collapsed" : ""}`}>
            <button className="skip-link" type="button" onClick={() => mainRef.current?.focus()}>Skip to content</button>
            <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
            {isMobile && sidebarOpen && <button className="sidebar-overlay" type="button" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
            <div className="layout-main">
                <header className="layout-header">
                    <button
                        className="sidebar-toggle"
                        type="button"
                        aria-label={toggleLabel}
                        aria-expanded={sidebarVisible}
                        title={toggleLabel}
                        onClick={toggleSidebar}
                    >
                        {/* Both icons stay rendered so they can cross-fade (motion.css). */}
                        <span className="sidebar-toggle-icons" aria-hidden="true">
                            <PanelLeftClose size={18} className={`sidebar-toggle-icon${sidebarVisible ? " is-shown" : ""}`} />
                            <PanelLeftOpen size={18} className={`sidebar-toggle-icon${sidebarVisible ? "" : " is-shown"}`} />
                        </span>
                    </button>
                    <NotificationBell />
                </header>
                <main className="layout-content" ref={mainRef} tabIndex={-1}>
                    <ConfirmProvider>
                        {/* A page's code loads on first visit; the sidebar and header stay in place meanwhile. */}
                        <Suspense fallback={<LoadingState label="Loading page..." />}>
                            <Outlet />
                        </Suspense>
                    </ConfirmProvider>
                </main>
            </div>
        </div>
    );
}
