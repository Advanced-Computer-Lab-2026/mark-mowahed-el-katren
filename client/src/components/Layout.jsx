import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Outlet, useLocation } from "react-router-dom";
import useNavigationFocus from "../hooks/useNavigationFocus.js";
import NotificationBell from "./NotificationBell.jsx";
import Sidebar from "./Sidebar";
import { ConfirmProvider } from "./ui";
import { getDocumentTitle } from "./navigation.js";
import "./Layout.css";
import { ThemeToggle } from "../theme/ThemeContext.jsx";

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

    const ToggleIcon = sidebarVisible ? PanelLeftClose : PanelLeftOpen;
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
                        <ToggleIcon size={18} />
                    </button>
                    <div className="layout-header-actions"><ThemeToggle /><NotificationBell /></div>
                </header>
                <main className="layout-content" ref={mainRef} tabIndex={-1}>
                    <ConfirmProvider>
                        <Outlet />
                    </ConfirmProvider>
                </main>
            </div>
        </div>
    );
}
