import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { Info, X } from "lucide-react";
import { dismissFeedback, getFeedback, subscribeToFeedback } from "../api/actionFeedback.js";
import { IconButton } from "./ui";
import "./ActionFeedback.css";

// The check and cross are drawn here rather than taken from Lucide: Lucide's check starts at its
// long end, and its length isn't one the drawing animation can know. pathLength="1" lets motion.css
// draw any stroke fully, short leg of the check first, as the hand would.
function ResultMark({ tone }) {
    return (
        <svg className="action-feedback-icon action-feedback-mark" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />
            {tone === "success"
                ? <path d="M8 12.5l2.75 2.75L16 10" pathLength="1" />
                : <><path d="M9 9l6 6" pathLength="1" /><path d="M15 9l-6 6" pathLength="1" /></>}
        </svg>
    );
}
// A failure says why, so it stays long enough to read.
const VISIBLE_MS = { success: 4000, error: 7000, info: 5000 };
const RECHECK_MS = 1000;
const GAP = 8;

function FeedbackPopup({ item }) {
    const ref = useRef(null);
    const { id, tone, title, detail, repeats, leaving, replaced } = item;

    // Closes by itself, but never while someone points at a popup, has the keyboard in one, or
    // is in another tab. A repeat starts the time again.
    useEffect(() => {
        let timer;
        function close() {
            const inUse = ref.current?.parentElement?.matches(":is(:hover, :focus-within)");
            if (inUse || document.hidden) timer = window.setTimeout(close, RECHECK_MS);
            else dismissFeedback(id);
        }
        timer = window.setTimeout(close, VISIBLE_MS[tone]);
        return () => window.clearTimeout(timer);
    }, [id, repeats, tone]);

    // The same result again: a small nudge, so it doesn't look as if nothing happened.
    useEffect(() => {
        if (repeats === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        ref.current?.animate([{ scale: 1 }, { scale: 1.03 }, { scale: 1 }], { duration: 220, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
    }, [repeats]);

    return (
        <div className={`action-feedback action-feedback-${tone}${detail ? " has-detail" : ""}${leaving ? " is-leaving" : ""}${replaced ? " is-replaced" : ""}`} ref={ref}>
            {tone === "info" ? <Info className="action-feedback-icon" size={18} aria-hidden="true" /> : <ResultMark tone={tone} />}
            <div className="action-feedback-text">
                <strong>{title}</strong>
                {detail && <p>{detail}</p>}
            </div>
            <IconButton icon={X} size={14} label="Close message" onClick={() => dismissFeedback(id)} />
        </div>
    );
}

/** The result of the last actions, for a few seconds, on every page. Mounted once, in main.jsx. */
export default function ActionFeedback() {
    const items = useSyncExternalStore(subscribeToFeedback, getFeedback);
    const regionRef = useRef(null);
    const newestId = items[0]?.id;

    // A popover shares the browser's top layer with dialogs, so a result is never hidden behind
    // one. Opening it again moves it above a dialog that opened later.
    useLayoutEffect(() => {
        const region = regionRef.current;
        if (!region?.showPopover) return;
        const isOpen = region.matches(":popover-open");
        if (isOpen && !document.querySelector("dialog:modal")) return;
        if (isOpen) region.hidePopover();
        region.showPopover();
    }, [newestId]);

    // Each popup is placed by its own offset, so the others can slide when one comes or goes.
    useLayoutEffect(() => {
        let y = 0;
        for (const popup of regionRef.current.children) {
            if (popup.classList.contains("is-leaving")) continue;
            popup.style.setProperty("--y", `${y}px`);
            y += popup.offsetHeight + GAP;
        }
    }, [items]);

    return (
        // Always rendered, so screen readers announce what appears inside it.
        <div className="action-feedback-region" ref={regionRef} popover="manual" role="status" aria-live="polite" aria-atomic="false">
            {items.map((item) => <FeedbackPopup key={item.id} item={item} />)}
        </div>
    );
}
