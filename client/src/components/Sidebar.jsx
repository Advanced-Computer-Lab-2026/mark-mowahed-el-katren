import { useState } from "react";
import { NavLink } from "react-router-dom";
import { Bell, BookOpen, Calendar, CalendarDays, ClipboardList, FileUp, GraduationCap, Layers, LayoutGrid, LayoutDashboard, LogOut, UserCheck, UserCog, UserRound, Users, WalletCards, X } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";

export default function Sidebar({ open, onClose }) {
    const { user, logout } = useAuth();
    const [loggingOut, setLoggingOut] = useState(false);
    const navItems = [];

    navItems.push({ path: "/notifications", label: "Notifications", icon: Bell });

    if (["normal_student", "advising_student"].includes(user.permissionRole)) {
        navItems.push({ path: "/student", label: "My schedule", icon: Calendar });
        if (user.permissionRole === "advising_student") {
            navItems.push({ path: "/student/preferences", label: "Scheduling preferences", icon: ClipboardList });
            navItems.push({ path: "/student/wallet", label: "My wallet", icon: WalletCards });
            navItems.push({ path: "/student/extra-hours", label: "Extra hours", icon: ClipboardList });
            navItems.push({ path: "/student/advisor", label: "My advisor", icon: UserCheck });
            navItems.push({ path: "/student/history", label: "Academic history", icon: GraduationCap });
        }
    }
    if (user.permissionRole === "advisor") {
        navItems.push(
            { path: "/advisor", label: "Advisor dashboard", icon: BookOpen },
            { path: "/advisor/students", label: "Advising students", icon: Users },
            { path: "/advisor/extra-hours", label: "Extra-hours requests", icon: ClipboardList },
            { path: "/staff/student-preferences", label: "Student preferences", icon: ClipboardList },
            { path: "/staff/student-schedules", label: "Student schedules", icon: Calendar },
            { path: "/staff/academic-history", label: "Academic history", icon: GraduationCap }
        );
    }
    if (user.permissionRole === "coordinator") {
        navItems.push(
            { path: "/coordinator", label: "Coordinator dashboard", icon: LayoutDashboard },
            { path: "/coordinator/advisors", label: "Manage advisors", icon: UserCog },
            { path: "/coordinator/advisor-assignments", label: "Assign advisors", icon: UserCheck },
            { path: "/coordinator/extra-hours", label: "Extra-hours requests", icon: ClipboardList },
            { path: "/coordinator/schedule-groups", label: "Schedule groups", icon: LayoutGrid },
            { path: "/staff/students", label: "Student directory", icon: Users },
            { path: "/staff/student-preferences", label: "Student preferences", icon: ClipboardList },
            { path: "/staff/student-schedules", label: "Student schedules", icon: Calendar },
            { path: "/staff/academic-history", label: "Academic history", icon: GraduationCap }
        );
    }
    if (user.permissionRole === "administrator") {
        navItems.push(
            { path: "/admin/courses", label: "Course catalogue", icon: BookOpen },
            { path: "/admin/courses/import", label: "Import courses", icon: FileUp },
            { path: "/admin/terms", label: "Academic terms", icon: CalendarDays },
            { path: "/admin/offerings", label: "Course offerings", icon: Layers },
            { path: "/staff/students", label: "Student directory", icon: Users },
            { path: "/staff/student-preferences", label: "Student preferences", icon: ClipboardList },
            { path: "/staff/student-schedules", label: "Student schedules", icon: Calendar },
            { path: "/staff/academic-history", label: "Academic history", icon: GraduationCap }
        );
    }
    if (["coordinator", "administrator"].includes(user.permissionRole)) navItems.push({ path: "/staff/extra-hours-financials", label: "Extra-hours financials", icon: WalletCards });
    navItems.push({ path: "/profile", label: "My profile", icon: UserRound });

    async function handleLogout() {
        setLoggingOut(true);
        await logout();
    }

    return (
        <aside className={`sidebar ${open ? "sidebar-open" : ""}`}>
            <div className="sidebar-brand">
                <div className="brand-logo">
                    <BookOpen size={20} className="accent-color" />
                </div>
                <span className="brand-name">EduSched</span>
                <button className="sidebar-close" type="button" aria-label="Close navigation" onClick={onClose}><X size={20} /></button>
            </div>
            
            <nav className="sidebar-nav">
                <div className="nav-section-title">Menu</div>
                {navItems.map((item) => {
                    const Icon = item.icon;
                    return (
                        <NavLink 
                            key={item.path} 
                            to={item.path} 
                            end={item.path === '/student' || item.path === '/coordinator' || item.path === "/advisor" || item.path === "/admin/courses"}
                            className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
                        >
                            <Icon size={18} />
                            <span>{item.label}</span>
                        </NavLink>
                    );
                })}
            </nav>

            <div className="sidebar-account">
                <span className="sidebar-account-avatar">{user.fullName.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span>
                <div><strong>{user.fullName}</strong><span>{user.email}</span></div>
            </div>
            <div className="sidebar-footer">
                <button className="nav-item danger" type="button" onClick={handleLogout} disabled={loggingOut}>
                    <LogOut size={18} />
                    <span>{loggingOut ? "Signing out..." : "Log out"}</span>
                </button>
            </div>
        </aside>
    );
}
