import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronsUpDown, LogOut, UserRound } from "lucide-react";
import { getInitials, getRoleLabel } from "./navigation.js";
import ThemeSwitch from "./ThemeSwitch.jsx";

/**
 * The account at the foot of the sidebar opens a small menu with the occasional actions:
 * profile, appearance and log out (2026-11-27, on user request; they were three permanent rows).
 * A disclosure, not an ARIA menu, so Tab and Enter work as everywhere else. Escape closes it and
 * returns focus to the button; clicking elsewhere, leaving it with Tab or navigating closes it.
 */
export default function AccountMenu({ user, onLogout, loggingOut }) {
    const [open, setOpen] = useState(false);
    const { pathname, search } = useLocation();
    const wrapperRef = useRef(null);
    const buttonRef = useRef(null);
    const menuId = useId();

    useEffect(() => setOpen(false), [pathname]);

    useEffect(() => {
        if (!open) return undefined;
        function onKey(event) {
            if (event.key !== "Escape") return;
            setOpen(false);
            buttonRef.current?.focus();
        }
        function onPointer(event) {
            if (!wrapperRef.current?.contains(event.target)) setOpen(false);
        }
        document.addEventListener("keydown", onKey);
        document.addEventListener("pointerdown", onPointer);
        return () => {
            document.removeEventListener("keydown", onKey);
            document.removeEventListener("pointerdown", onPointer);
        };
    }, [open]);

    function onBlur(event) {
        if (open && event.relatedTarget && !wrapperRef.current?.contains(event.relatedTarget)) setOpen(false);
    }

    const role = getRoleLabel(user.permissionRole);
    return (
        <div className="account" ref={wrapperRef} onBlur={onBlur}>
            <button
                ref={buttonRef}
                type="button"
                className={`sidebar-account${pathname === "/profile" ? " active" : ""}`}
                aria-expanded={open}
                aria-controls={open ? menuId : undefined}
                aria-label={`Account: ${user.fullName}, ${role}`}
                onClick={() => setOpen((current) => !current)}
            >
                <span className="sidebar-account-avatar" aria-hidden="true">{getInitials(user.fullName)}</span>
                <span className="sidebar-account-copy">
                    <strong>{user.fullName}</strong>
                    <span>{role}</span>
                </span>
                <ChevronsUpDown className="sidebar-account-chevron" size={16} aria-hidden="true" />
            </button>
            {/* After the button, so Tab moves from the button into the menu; CSS draws it above. */}
            {open && (
                <div className="account-menu" id={menuId} role="group" aria-label="Account">
                    <Link className="nav-item" to="/profile" state={{ from: pathname === "/profile" ? undefined : pathname + search }}>
                        <UserRound size={18} aria-hidden="true" />
                        <span>My profile</span>
                    </Link>
                    <ThemeSwitch />
                    <div className="account-menu-divider" role="separator" />
                    <button className="nav-item" type="button" onClick={onLogout} disabled={loggingOut}>
                        <LogOut size={18} aria-hidden="true" />
                        <span>{loggingOut ? "Signing out..." : "Log out"}</span>
                    </button>
                </div>
            )}
        </div>
    );
}
