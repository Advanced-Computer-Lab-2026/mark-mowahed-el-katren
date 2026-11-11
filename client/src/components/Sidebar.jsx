import { useLayoutEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { BookOpen, LogOut, X } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";
import { getRoleHome } from "../auth/roleHome.js";
import { APP_NAME, getInitials, getNavItems, getRoleLabel, isNavItemActive } from "./navigation.js";
import ThemeSwitch from "./ThemeSwitch.jsx";

export default function Sidebar({ open, onClose }) {
    const { user, logout } = useAuth();
    const { pathname } = useLocation();
    const [loggingOut, setLoggingOut] = useState(false);

    // One highlight behind the links slides to the active page. It is placed before paint, so it
    // never flashes; it appears in place the first time and only slides between pages after that.
    const navRef = useRef(null);
    const indicatorRef = useRef(null);
    const [indicator, setIndicator] = useState({ visible: false, sliding: false });

    useLayoutEffect(() => {
        const nav = navRef.current;
        const highlight = indicatorRef.current;
        if (!nav || !highlight) return undefined;

        let frame = 0;
        function place() {
            const active = nav.querySelector(".nav-item.active");
            if (!active) {
                setIndicator({ visible: false, sliding: false });
                return;
            }
            highlight.style.transform = `translateY(${active.offsetTop}px)`;
            highlight.style.height = `${active.offsetHeight}px`;
            setIndicator((current) => (current.visible ? current : { visible: true, sliding: false }));
            // Turn sliding on after this position is painted, so arriving from "no active link" doesn't slide in.
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => setIndicator((current) => (current.sliding ? current : { visible: true, sliding: true })));
        }

        place();
        // Keeps it aligned when the sidebar or window is resized.
        const observer = new ResizeObserver(place);
        observer.observe(nav);
        return () => {
            cancelAnimationFrame(frame);
            observer.disconnect();
        };
    }, [pathname]);

    async function handleLogout() {
        setLoggingOut(true);
        await logout();
    }

    return (
        <aside className={`sidebar ${open ? "sidebar-open" : ""}`}>
            <div className="sidebar-brand">
                <Link className="brand-link" to={getRoleHome(user.permissionRole)}>
                    <span className="brand-logo"><BookOpen size={18} aria-hidden="true" /></span>
                    <span className="brand-name">{APP_NAME}</span>
                </Link>
                <button className="sidebar-close" type="button" aria-label="Close navigation" onClick={onClose}><X size={20} /></button>
            </div>

            <nav className="sidebar-nav" aria-label="Main" ref={navRef}>
                <span
                    ref={indicatorRef}
                    className={`nav-indicator${indicator.visible ? " is-visible" : ""}${indicator.sliding ? " is-sliding" : ""}`}
                    aria-hidden="true"
                />
                {getNavItems(user.permissionRole).map((item) => {
                    const Icon = item.icon;
                    const active = isNavItemActive(item, pathname);
                    return (
                        <Link key={item.path} to={item.path} className={`nav-item ${active ? "active" : ""}`} aria-current={active ? "page" : undefined}>
                            <Icon size={18} aria-hidden="true" />
                            <span>{item.label}</span>
                        </Link>
                    );
                })}
            </nav>

            <div className="sidebar-footer">
                <NavLink className={({ isActive }) => `sidebar-account ${isActive ? "active" : ""}`} to="/profile" aria-label={`My profile: ${user.fullName}, ${getRoleLabel(user.permissionRole)}`}>
                    <span className="sidebar-account-avatar" aria-hidden="true">{getInitials(user.fullName)}</span>
                    <span className="sidebar-account-copy">
                        <strong>{user.fullName}</strong>
                        <span>{getRoleLabel(user.permissionRole)}</span>
                    </span>
                </NavLink>
                <ThemeSwitch />
                <button className="nav-item" type="button" onClick={handleLogout} disabled={loggingOut}>
                    <LogOut size={18} aria-hidden="true" />
                    <span>{loggingOut ? "Signing out..." : "Log out"}</span>
                </button>
            </div>
        </aside>
    );
}
