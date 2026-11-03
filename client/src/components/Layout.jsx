import { useEffect, useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import Sidebar from "./Sidebar";
import { ThemeToggle } from "../theme/ThemeContext.jsx";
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
    const { user } = useAuth();
    const location = useLocation();
    const isMobile = useIsMobile();
    // Mobile: the slide-in drawer. Desktop: the remembered collapsed state.
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [collapsed, setCollapsed] = useState(readCollapsed);
    const sidebarVisible = isMobile ? sidebarOpen : !collapsed;
    const initials = user.fullName.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();
    const roleLabel = user.permissionRole.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
    const pageTitles = {
        "/student": "My schedule",
        "/student/preferences": "Scheduling preferences",
        "/student/wallet": "My wallet",
        "/student/extra-hours": "My extra hours",
        "/staff/extra-hours-financials": "Extra-hours financials",
        "/student/advisor": "My advisor",
        "/notifications": "Notifications",
        "/advisor": "Advisor dashboard",
        "/advisor/students": "Advising students",
        "/advisor/extra-hours": "Extra-hours requests",
        "/coordinator/extra-hours": "Extra-hours requests",
        "/coordinator": "Coordinator dashboard",
        "/coordinator/advisors": "Manage advisors",
        "/coordinator/advisor-assignments": "Assign advisors",
        "/coordinator/schedule-groups": "Standard schedule templates",
        "/staff/student-preferences": "Student preferences",
        "/staff/students": "Student directory",
        "/staff/student-schedules": "Student schedules",
        "/student/history": "Academic history",
        "/staff/academic-history": "Academic history",
        "/admin/courses": "Course catalogue",
        "/admin/courses/import": "Import courses",
        "/admin/terms": "Academic terms",
        "/admin/offerings": "Course offerings",
        "/profile": "My profile",
    };
    const extraHoursTitle = location.pathname.includes("/extra-hours/")
        ? (location.pathname.endsWith("/new") ? "New extra-hours request" : "Extra-hours request") : null;

    useEffect(() => setSidebarOpen(false), [location.pathname]);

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
            <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
            {isMobile && sidebarOpen && <button className="sidebar-overlay" type="button" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
            <main className="layout-main">
                <header className="layout-header">
                    <div className="layout-header-title">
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
                        <div><span>University portal</span><h2>{pageTitles[location.pathname] || extraHoursTitle || (location.pathname.startsWith("/advisor/students/") ? "Advising student" : location.pathname.startsWith("/staff/students/") ? "Student details" : location.pathname.startsWith("/staff/academic-history/") ? "Academic history" : location.pathname.startsWith("/staff/student-preferences/") ? "Student preferences" : location.pathname.startsWith("/staff/student-schedules/") ? "Student schedules" : "GUC Scheduling")}</h2></div>
                    </div>
                    <div className="user-profile">
                        <ThemeToggle />
                        <div className="user-profile-copy"><strong>{user.fullName}</strong><span>{roleLabel}</span></div>
                        <div className="avatar" aria-hidden="true">{initials}</div>
                    </div>
                </header>
                <div className="layout-content">
                    <Outlet />
                </div>
            </main>
        </div>
    );
}
