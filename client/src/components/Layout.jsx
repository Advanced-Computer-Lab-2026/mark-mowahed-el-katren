import { useEffect, useState } from "react";
import { Menu } from "lucide-react";
import { Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import Sidebar from "./Sidebar";
import "./Layout.css";

export default function Layout() {
    const { user } = useAuth();
    const location = useLocation();
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const initials = user.fullName.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();
    const roleLabel = user.permissionRole.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
    const pageTitles = {
        "/student": "My schedule",
        "/student/preferences": "Scheduling preferences",
        "/student/wallet": "My wallet",
        "/student/advisor": "My advisor",
        "/notifications": "Notifications",
        "/advisor": "Advisor dashboard",
        "/coordinator": "Coordinator dashboard",
        "/coordinator/advisors": "Manage advisors",
        "/coordinator/advisor-assignments": "Assign advisors",
        "/staff/student-preferences": "Student preferences",
        "/admin/courses": "Course catalogue",
        "/admin/terms": "Academic terms",
        "/profile": "My profile",
    };

    useEffect(() => setSidebarOpen(false), [location.pathname]);

    return (
        <div className="layout-root">
            <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
            {sidebarOpen && <button className="sidebar-overlay" type="button" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
            <main className="layout-main">
                <header className="layout-header">
                    <div className="layout-header-title">
                        <button className="mobile-menu-button" type="button" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}><Menu size={21} /></button>
                        <div><span>University portal</span><h2>{pageTitles[location.pathname] || (location.pathname.startsWith("/staff/student-preferences/") ? "Student preferences" : "GUC Scheduling")}</h2></div>
                    </div>
                    <div className="user-profile">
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
