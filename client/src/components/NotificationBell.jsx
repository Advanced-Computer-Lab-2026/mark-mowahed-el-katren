import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Bell, CheckCheck, Inbox } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import {
    INBOX_PATH,
    NOTIFICATIONS_CHANGED_EVENT,
    announceInboxChange,
    listDate,
    preview,
    senderName,
} from "../pages/messages/inboxShared.js";
import { conversationPath } from "../pages/messages/messagesShared.js";
import { Button, ErrorState, LoadingState } from "./ui";
import "./NotificationBell.css";

export { NOTIFICATIONS_CHANGED_EVENT };

const SHOWN = 6;
const POLL_MS = 60000;
// A little longer than the closing animation in motion.css.
const CLOSE_MS = 160;
const SOURCE = "bell";

function reducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * The bell in the top bar. It counts unread items, checks for new ones every minute, and opens a
 * short list of the latest ones that pops out of the bell. The whole inbox is a click away.
 */
export default function NotificationBell() {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const panelId = useId();
    const wrapRef = useRef(null);
    const buttonRef = useRef(null);
    const panelRef = useRef(null);
    const iconRef = useRef(null);
    const countRef = useRef(null);
    const lastCount = useRef(null);
    const [unreadCount, setUnreadCount] = useState(0);
    // closed → open → closing → closed. Closing keeps the panel in the page while it animates out.
    const [state, setState] = useState("closed");
    const [items, setItems] = useState(null);
    const [loadError, setLoadError] = useState("");
    const [markingAll, setMarkingAll] = useState(false);
    const open = state === "open";
    const openRef = useRef(false);
    openRef.current = open;

    const loadCount = useCallback(async () => {
        try {
            const { data } = await axiosClient.get("/notifications/unread-count");
            setUnreadCount(data.unreadCount);
            // Something new arrived: the bell rings once and the inbox refreshes.
            if (lastCount.current !== null && data.unreadCount > lastCount.current) {
                announceInboxChange(SOURCE);
                if (!reducedMotion()) {
                    iconRef.current?.animate(
                        [{ rotate: "0deg" }, { rotate: "14deg" }, { rotate: "-10deg" }, { rotate: "6deg" }, { rotate: "0deg" }],
                        { duration: 600, easing: "ease-in-out" },
                    );
                }
            }
            lastCount.current = data.unreadCount;
        } catch {
            // The count is a convenience; the inbox reports real failures.
        }
    }, []);

    const loadItems = useCallback(async () => {
        setLoadError("");
        try {
            const { data } = await axiosClient.get("/notifications", { params: { limit: SHOWN } });
            setItems(data.notifications);
            setUnreadCount(data.unreadCount);
            lastCount.current = data.unreadCount;
        } catch (error) {
            setLoadError(error.response?.data?.message || "We could not load your notifications.");
        }
    }, []);

    useEffect(() => {
        loadCount();
        const timer = window.setInterval(() => { if (!document.hidden) loadCount(); }, POLL_MS);
        function changed(event) {
            if (event.detail?.source === SOURCE) return;
            loadCount();
            if (openRef.current) loadItems();
        }
        window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, changed);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, changed);
        };
    }, [pathname, loadCount, loadItems]);

    // The count badge pops when it goes up.
    useEffect(() => {
        if (unreadCount > 0 && !reducedMotion()) {
            countRef.current?.animate([{ scale: 0.6 }, { scale: 1.15 }, { scale: 1 }], { duration: 260, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
        }
    }, [unreadCount]);

    // A direct message opens its conversation; everything else opens in the inbox, which reads it.
    function openItem(item) {
        close();
        if (item.relatedResource !== "Conversation" || !item.relatedResourceId) {
            navigate(`${INBOX_PATH}/${item._id}`);
            return;
        }
        if (!item.isRead) {
            axiosClient.patch(`/notifications/${item._id}/read`, null, { feedback: false })
                .then(() => { loadCount(); announceInboxChange(SOURCE); })
                .catch(() => {});
        }
        navigate(conversationPath(item.relatedResourceId));
    }

    const close = useCallback((returnFocus = false) => {
        setState((current) => (current === "open" ? "closing" : current));
        if (returnFocus) buttonRef.current?.focus();
    }, []);

    useEffect(() => {
        if (state !== "closing") return undefined;
        const timer = window.setTimeout(() => setState("closed"), reducedMotion() ? 0 : CLOSE_MS);
        return () => window.clearTimeout(timer);
    }, [state]);

    function toggle() {
        if (open) {
            close();
            return;
        }
        setState("open");
        loadItems();
    }

    // Closes on Escape, on a click elsewhere, when the keyboard leaves it, and when the page changes.
    useEffect(() => {
        if (!open) return undefined;
        panelRef.current?.focus();
        function onKey(event) { if (event.key === "Escape") close(true); }
        function onPointer(event) { if (!wrapRef.current?.contains(event.target)) close(); }
        document.addEventListener("keydown", onKey);
        document.addEventListener("pointerdown", onPointer);
        return () => {
            document.removeEventListener("keydown", onKey);
            document.removeEventListener("pointerdown", onPointer);
        };
    }, [open, close]);

    useEffect(() => { close(); }, [pathname, close]);

    function onBlur(event) {
        if (open && event.relatedTarget && !wrapRef.current?.contains(event.relatedTarget)) close();
    }

    async function markAllRead() {
        setMarkingAll(true);
        try {
            await axiosClient.patch("/notifications/read-all");
            setUnreadCount(0);
            lastCount.current = 0;
            setItems((current) => current?.map((item) => ({ ...item, isRead: true })) ?? current);
            announceInboxChange(SOURCE);
        } catch {
            // The red popup from axiosClient says why.
        } finally {
            setMarkingAll(false);
        }
    }

    const label = unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications";
    const inInbox = pathname.startsWith("/messages");

    return (
        <div className="bell" ref={wrapRef} onBlur={onBlur}>
            <button
                ref={buttonRef}
                type="button"
                className={`header-icon-link ${open || inInbox ? "active" : ""}`}
                aria-label={label}
                title={label}
                aria-expanded={open}
                aria-controls={state !== "closed" ? panelId : undefined}
                aria-haspopup="dialog"
                onClick={toggle}
            >
                <span className="bell-icon" ref={iconRef}><Bell size={18} aria-hidden="true" /></span>
                {unreadCount > 0 && <span className="header-count" ref={countRef} aria-hidden="true">{unreadCount > 99 ? "99+" : unreadCount}</span>}
            </button>

            {state !== "closed" && (
                <div
                    id={panelId}
                    ref={panelRef}
                    className={`bell-popup ${state === "closing" ? "is-closing" : ""}`}
                    role="dialog"
                    aria-label="Latest notifications"
                    tabIndex={-1}
                >
                    <div className="bell-popup-head">
                        <h2>Notifications</h2>
                        <span className="muted">{unreadCount > 0 ? `${unreadCount} unread` : "All read"}</span>
                        <Button className="btn-sm bell-popup-mark" icon={CheckCheck} loading={markingAll} disabled={unreadCount === 0} onClick={markAllRead}>Mark all read</Button>
                    </div>

                    {!items ? (
                        loadError ? <ErrorState message={loadError} onRetry={loadItems} /> : <LoadingState label="Loading..." />
                    ) : items.length === 0 ? (
                        <p className="bell-popup-empty"><Inbox size={20} aria-hidden="true" /> Nothing here yet.</p>
                    ) : (
                        <ul className="bell-popup-list">
                            {items.map((item, index) => (
                                <li key={item._id} style={{ "--i": index }}>
                                    <button
                                        type="button"
                                        className={`bell-popup-item ${item.isRead ? "" : "is-unread"}`}
                                        onClick={() => openItem(item)}
                                    >
                                        <span className="inbox-dot" aria-hidden="true" />
                                        <span className="bell-popup-text">
                                            <span className="bell-popup-top">
                                                <strong>{senderName(item)}</strong>
                                                <time dateTime={item.createdAt}>{listDate(item.createdAt)}</time>
                                            </span>
                                            <span className="bell-popup-title">{!item.isRead && <span className="sr-only">Unread: </span>}{item.title}</span>
                                            <span className="bell-popup-preview">{preview(item.message, 90)}</span>
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}

                    <Link className="bell-popup-all" to={INBOX_PATH} onClick={() => close()}>Open the inbox</Link>
                </div>
            )}
        </div>
    );
}
