import { createContext, useContext, useEffect, useState } from "react";
import { IconButton } from "../components/ui";
import { Moon, Sun } from "lucide-react";

const ThemeContext = createContext(null);
export function ThemeProvider({ children }) {
    const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || "light");
    useEffect(() => {
        document.documentElement.dataset.theme = theme;
        try { localStorage.setItem("guc-theme", theme); } catch { /* Current session still works. */ }
    }, [theme]);
    useEffect(() => {
        const sync = (event) => {
            if (event.key === "guc-theme" && ["light", "dark"].includes(event.newValue)) setTheme(event.newValue);
        };
        window.addEventListener("storage", sync);
        return () => window.removeEventListener("storage", sync);
    }, []);
    return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}
export function ThemeToggle() {
    const { theme, setTheme } = useContext(ThemeContext);
    const dark = theme === "dark";
    const Icon = dark ? Sun : Moon;
    return <IconButton icon={Icon} label={`Switch to ${dark ? "light" : "dark"} mode`} onClick={() => setTheme(dark ? "light" : "dark")} />;
}
