import { useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { BookOpen, LogOut, X } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";
import { getRoleHome } from "../auth/roleHome.js";
import { APP_NAME, getInitials, getNavItems, getRoleLabel, isNavItemActive } from "./navigation.js";

export default function Sidebar({ open, onClose }) {
    const { user, logout } = useAuth();
    const { pathname } = useLocation();
    const [loggingOut, setLoggingOut] = useState(false);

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

            <nav className="sidebar-nav" aria-label="Main">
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
                <button className="nav-item" type="button" onClick={handleLogout} disabled={loggingOut}>
                    <LogOut size={18} aria-hidden="true" />
                    <span>{loggingOut ? "Signing out..." : "Log out"}</span>
                </button>
            </div>
        </aside>
    );
}
