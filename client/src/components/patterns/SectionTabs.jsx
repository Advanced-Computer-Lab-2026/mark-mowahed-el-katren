import { NavLink } from "react-router-dom";
import "./SectionTabs.css";

// Links between sibling pages of one area. Each tab is a real route, so direct links and Back keep working.
export default function SectionTabs({ label, items }) {
    return (
        <nav className="section-tabs" aria-label={label}>
            {items.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `section-tab ${isActive ? "active" : ""}`}>
                    {item.label}
                </NavLink>
            ))}
        </nav>
    );
}
