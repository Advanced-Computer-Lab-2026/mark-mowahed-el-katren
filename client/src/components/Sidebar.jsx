import { useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { BookOpen, X } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";
import { getRoleHome } from "../auth/roleHome.js";
import AccountMenu from "./AccountMenu.jsx";
import { APP_NAME, getNavGroups, isNavItemActive } from "./navigation.js";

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
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => setIndicator((current) => (current.sliding ? current : { visible: true, sliding: true })));
        }

        place();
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
                {getNavGroups(user.permissionRole).map(({ group, items }) => {
                    const links = items.map((item) => {
                        const Icon = item.icon;
                        const active = isNavItemActive(item, pathname);
                        return (
                            <Link key={item.path} to={item.path} className={`nav-item ${active ? "active" : ""}`} aria-current={active ? "page" : undefined}>
                                <Icon size={18} aria-hidden="true" />
                                <span>{item.label}</span>
                            </Link>
                        );
                    });
                    if (!group) return links;
                    const headingId = `nav-group-${group.toLowerCase()}`;
                    return (
                        <div className="nav-group" role="group" aria-labelledby={headingId} key={group}>
                            <span className="nav-group-label" id={headingId}>{group}</span>
                            {links}
                        </div>
                    );
                })}
            </nav>

            <div className="sidebar-footer">
                <AccountMenu user={user} onLogout={handleLogout} loggingOut={loggingOut} />
            </div>
        </aside>
    );
}
