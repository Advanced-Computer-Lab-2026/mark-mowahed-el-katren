import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { Bell } from "lucide-react";
import axiosClient from "../api/axiosClient.js";

// Fired by the notifications page after it marks items as read.
export const NOTIFICATIONS_CHANGED_EVENT = "notifications-changed";

export default function NotificationBell() {
    const { pathname, search } = useLocation();
    const [unreadCount, setUnreadCount] = useState(0);

    useEffect(() => {
        let cancelled = false;

        async function loadCount() {
            try {
                const { data } = await axiosClient.get("/notifications/unread-count");
                if (!cancelled) setUnreadCount(data.unreadCount);
            } catch {
                // The count is a convenience; the notifications page reports real failures.
            }
        }

        loadCount();
        window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, loadCount);
        return () => {
            cancelled = true;
            window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, loadCount);
        };
    }, [pathname]);

    const label = unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications";

    return (
        <NavLink className={({ isActive }) => `header-icon-link ${isActive ? "active" : ""}`} to="/notifications" state={{ from: pathname === "/notifications" ? undefined : pathname + search }} aria-label={label} title={label}>
            <Bell size={18} aria-hidden="true" />
            {unreadCount > 0 && <span className="header-count" aria-hidden="true">{unreadCount > 99 ? "99+" : unreadCount}</span>}
        </NavLink>
    );
}
