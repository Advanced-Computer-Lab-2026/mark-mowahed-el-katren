import { NavLink } from "react-router-dom";
import { Calendar, BookOpen, AlertCircle, Clock, Settings, LogOut } from "lucide-react";

export default function Sidebar() {
    const navItems = [
        { path: "/student", label: "My Schedule", icon: Calendar },
        { path: "/student/courses", label: "Course Offerings", icon: BookOpen },
        { path: "/student/overrides", label: "Override Requests", icon: AlertCircle },
        { path: "/student/history", label: "Academic History", icon: Clock },
    ];

    return (
        <aside className="sidebar">
            <div className="sidebar-brand">
                <div className="brand-logo">
                    <BookOpen size={20} className="accent-color" />
                </div>
                <span className="brand-name">EduSched</span>
            </div>
            
            <nav className="sidebar-nav">
                <div className="nav-section-title">Menu</div>
                {navItems.map((item) => {
                    const Icon = item.icon;
                    return (
                        <NavLink 
                            key={item.path} 
                            to={item.path} 
                            end={item.path === '/student'}
                            className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
                        >
                            <Icon size={18} />
                            <span>{item.label}</span>
                        </NavLink>
                    );
                })}
            </nav>

            <div className="sidebar-footer">
                <button className="nav-item">
                    <Settings size={18} />
                    <span>Settings</span>
                </button>
                <button className="nav-item danger">
                    <LogOut size={18} />
                    <span>Log out</span>
                </button>
            </div>
        </aside>
    );
}
