import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { CircleCheck, CircleX, Info, X } from "lucide-react";
import { dismissFeedback, getFeedback, subscribeToFeedback } from "../api/actionFeedback.js";
import { IconButton } from "./ui";
import "./ActionFeedback.css";

const ICONS = { success: CircleCheck, error: CircleX, info: Info };
// A failure says why, so it stays long enough to read.
const VISIBLE_MS = { success: 4000, error: 7000, info: 5000 };
const RECHECK_MS = 1000;
const GAP = 8;

function FeedbackPopup({ item }) {
    const ref = useRef(null);
    const { id, tone, title, detail, repeats, leaving } = item;
    const Icon = ICONS[tone];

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

    return (
        <div className={`action-feedback action-feedback-${tone}${detail ? " has-detail" : ""}${leaving ? " is-leaving" : ""}`} ref={ref}>
            <Icon className="action-feedback-icon" size={18} aria-hidden="true" />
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

    // Newest at the bottom; each older popup is lifted by the height of those below it, so the
    // others move up smoothly when one comes or goes.
    // All heights are read first and written after, so the browser lays out once (gsap-performance).
    useLayoutEffect(() => {
        const popups = [...regionRef.current.children].filter((popup) => !popup.classList.contains("is-leaving"));
        const heights = popups.map((popup) => popup.offsetHeight);
        let y = 0;
        popups.forEach((popup, index) => {
            popup.style.setProperty("--y", `${-y}px`);
            y += heights[index] + GAP;
        });
    }, [items]);

    return (
        // Always rendered, so screen readers announce what appears inside it.
        <div className="action-feedback-region" ref={regionRef} popover="manual" role="status" aria-live="polite" aria-atomic="false">
            {items.map((item) => <FeedbackPopup key={item.id} item={item} />)}
        </div>
    );
}
