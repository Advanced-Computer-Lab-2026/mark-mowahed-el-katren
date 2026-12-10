import { useLayoutEffect, useRef } from "react";
import { NavLink, useLocation } from "react-router-dom";
import "./SectionTabs.css";

// Where each set of tabs last had its underline, by label. Pages that share tabs (such as the two
// Advisors pages) each mount their own SectionTabs, so this lets the line slide between them too.
const lastPlace = new Map();

function place(bar, { left, width }) {
    bar.style.transform = `translateX(${left}px) scaleX(${width})`;
}

// Puts the line somewhere at once, with no transition.
function jump(bar, spot) {
    bar.classList.add("is-jumping");
    place(bar, spot);
    bar.getBoundingClientRect();
    bar.classList.remove("is-jumping");
}

// Links between sibling pages of one area. Each tab is a real route, so direct links and Back keep working.
// The underline slides from the tab you left to the one you chose (motion.css).
export default function SectionTabs({ label, items }) {
    const { pathname } = useLocation();
    const navRef = useRef(null);
    const barRef = useRef(null);

    useLayoutEffect(() => {
        const nav = navRef.current;
        const bar = barRef.current;
        if (!nav || !bar) return undefined;

        function measure() {
            const active = nav.querySelector(".section-tab.active");
            return active ? { left: active.offsetLeft, width: active.offsetWidth } : null;
        }

        const next = measure();
        const previous = lastPlace.get(label);
        bar.classList.toggle("is-shown", Boolean(next));
        if (!next) return undefined;

        // A line already on screen just moves on from where it is. A new one (another page's tabs)
        // starts where the last one was, then travels. With nowhere to start from, it just appears.
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduced) jump(bar, next);
        else if (!bar.style.transform) jump(bar, previous ?? next);
        place(bar, next);

        // A resize (a scrollbar appearing as the page loads, say) keeps the line under its tab. It
        // redirects the line rather than snapping it, so a slide in progress isn't cut short. The
        // observer also reports once as soon as it starts; only a real change counts.
        let width = nav.offsetWidth;
        const observer = new ResizeObserver(() => {
            if (nav.offsetWidth === width) return;
            width = nav.offsetWidth;
            const now = measure();
            if (now) place(bar, now);
        });
        observer.observe(nav);
        return () => {
            observer.disconnect();
            // Remember where the line is right now, even halfway through a slide, so tabs drawn
            // next (on the next page, or again while it loads) carry on from there.
            const now = new DOMMatrix(getComputedStyle(bar).transform);
            lastPlace.set(label, { left: now.e, width: now.a });
        };
    }, [pathname, label, items]);

    return (
        <nav className="section-tabs has-indicator" aria-label={label} ref={navRef}>
            {items.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `section-tab ${isActive ? "active" : ""}`}>
                    {item.label}
                </NavLink>
            ))}
            <span className="section-tabs-bar" ref={barRef} aria-hidden="true" />
        </nav>
    );
}
