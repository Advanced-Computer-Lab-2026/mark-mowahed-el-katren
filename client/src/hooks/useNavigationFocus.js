import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const RESTORE_TIMEOUT_MS = 2000;

/**
 * What a new page does on arrival: it starts at the top, with the keyboard in its content.
 * Going Back returns to the earlier scroll position once the page has grown tall enough,
 * because lists reload their rows after the browser's own restoration has already given up.
 * Focus stays put if it's still in the content, as with section tabs.
 */
export default function useNavigationFocus(contentRef) {
    const location = useLocation();
    const navigationType = useNavigationType();
    const lastPath = useRef(location.pathname);
    const positions = useRef(new Map());
    const keyRef = useRef(location.key);
    keyRef.current = location.key;

    useEffect(() => {
        const remember = () => positions.current.set(keyRef.current, window.scrollY);
        window.addEventListener("scroll", remember, { passive: true });
        return () => window.removeEventListener("scroll", remember);
    }, []);

    useEffect(() => {
        if (lastPath.current === location.pathname) return undefined;
        lastPath.current = location.pathname;

        if (!contentRef.current?.contains(document.activeElement)) contentRef.current?.focus({ preventScroll: true });

        const target = navigationType === "POP" ? positions.current.get(location.key) : 0;
        if (!target) {
            window.scrollTo(0, 0);
            return undefined;
        }

        const started = Date.now();
        const timer = window.setInterval(() => {
            const tallEnough = document.documentElement.scrollHeight >= target + window.innerHeight;
            if (tallEnough) window.scrollTo(0, target);
            if (tallEnough || Date.now() - started > RESTORE_TIMEOUT_MS) window.clearInterval(timer);
        }, 50);
        return () => window.clearInterval(timer);
    }, [contentRef, location.key, location.pathname, navigationType]);
}
