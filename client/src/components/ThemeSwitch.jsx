import { useState } from "react";
import { Moon } from "lucide-react";

// The choice is remembered per browser. index.html applies it before the first paint.
const STORAGE_KEY = "theme";

function currentTheme() {
    return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function applyTheme(theme) {
    const root = document.documentElement;
    // Swap every color at once: without this, elements with color transitions would fade
    // while the rest snap, for a patchy moment. The switch itself keeps its motion (motion.css).
    root.classList.add("theme-switching");
    root.dataset.theme = theme;
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theme-switching")));
    try {
        localStorage.setItem(STORAGE_KEY, theme);
    } catch {
        // Private windows can refuse storage; the theme still applies for this visit.
    }
}

/** Sidebar row: "Dark mode" with an iOS-style switch. The whole row is the switch. */
export default function ThemeSwitch() {
    const [theme, setTheme] = useState(currentTheme);
    const dark = theme === "dark";

    function toggle() {
        const next = dark ? "light" : "dark";
        setTheme(next);
        applyTheme(next);
    }

    return (
        <button type="button" role="switch" aria-checked={dark} className="nav-item theme-row" onClick={toggle}>
            <Moon size={18} aria-hidden="true" />
            <span>Dark mode</span>
            <span className={`theme-switch${dark ? " is-on" : ""}`} aria-hidden="true">
                <span className="theme-switch-knob" />
            </span>
        </button>
    );
}
