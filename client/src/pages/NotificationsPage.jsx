import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck, Check, ExternalLink } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import { NOTIFICATIONS_CHANGED_EVENT } from "../components/NotificationBell.jsx";
import "./NotificationsPage.css";

function formatNotificationType(type) {
    return type.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? "Date unavailable"
        : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export default function NotificationsPage() {
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [unreadOnly, setUnreadOnly] = useState(false);
    const [loading, setLoading] = useState(true);
    const [savingId, setSavingId] = useState("");
    const [markingAll, setMarkingAll] = useState(false);
    const [error, setError] = useState("");

    const loadNotifications = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const { data } = await axiosClient.get("/notifications", {
                params: { limit: 100, ...(unreadOnly ? { unreadOnly: "true" } : {}) },
            });
            setNotifications(data.notifications);
            setUnreadCount(data.unreadCount);
        } catch (requestError) {
            setError(requestError.response?.data?.message || "Could not load notifications.");
        } finally {
            setLoading(false);
        }
    }, [unreadOnly]);

    useEffect(() => {
        loadNotifications();
    }, [loadNotifications]);

    async function markRead(id) {
        setSavingId(id);
        setError("");
        try {
            const { data } = await axiosClient.patch(`/notifications/${id}/read`);
            setNotifications((current) => current
                .map((notification) => notification._id === id ? data.notification : notification)
                .filter((notification) => !unreadOnly || !notification.isRead));
            setUnreadCount((current) => Math.max(0, current - 1));
            window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
        } catch (requestError) {
            setError(requestError.response?.data?.message || "Could not mark this notification as read.");
        } finally {
            setSavingId("");
        }
    }

    async function markAllRead() {
        setMarkingAll(true);
        setError("");
        try {
            await axiosClient.patch("/notifications/read-all");
            await loadNotifications();
            window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
        } catch (requestError) {
            setError(requestError.response?.data?.message || "Could not mark notifications as read.");
        } finally {
            setMarkingAll(false);
        }
    }

    return (
        <section className="notifications-page">
            <header className="notifications-heading">
                <div>
                    <span className="notifications-eyebrow">Updates</span>
                    <h1>Notifications</h1>
                    <p>Messages and updates addressed to your account.</p>
                </div>
                <div className="notifications-heading-actions">
                    <span className="badge badge-accent">{unreadCount} unread</span>
                    <button className="btn btn-outline-primary" type="button" onClick={markAllRead} disabled={markingAll || unreadCount === 0}>
                        <CheckCheck size={16} /> {markingAll ? "Marking…" : "Mark all as read"}
                    </button>
                </div>
            </header>

            <div className="notifications-toolbar">
                <div className="notifications-filter" aria-label="Notification filter">
                    <button className={`btn ${!unreadOnly ? "btn-primary" : "btn-outline-primary"}`} type="button" aria-pressed={!unreadOnly} onClick={() => setUnreadOnly(false)}>All</button>
                    <button className={`btn ${unreadOnly ? "btn-primary" : "btn-outline-primary"}`} type="button" aria-pressed={unreadOnly} onClick={() => setUnreadOnly(true)}>Unread</button>
                </div>
                <button className="btn btn-outline-primary" type="button" onClick={loadNotifications} disabled={loading}>
                    {loading ? "Refreshing…" : "Refresh"}
                </button>
            </div>

            {error && <div className="notifications-message notifications-error" role="alert">{error}</div>}
            {loading ? <div className="state" role="status">Loading notifications…</div> : notifications.length === 0 ? (
                <div className="card notifications-empty">
                    <Bell size={24} />
                    <h2>{unreadOnly ? "You’re all caught up" : "No notifications yet"}</h2>
                    <p>{unreadOnly ? "You have no unread notifications." : "New updates for your account will appear here."}</p>
                </div>
            ) : (
                <div className="notifications-list">
                    {notifications.map((notification) => (
                        <article className={`card notification-card ${notification.isRead ? "notification-read" : "notification-unread"}`} key={notification._id}>
                            <div className="notification-mark" aria-hidden="true">{notification.isRead ? <Check size={16} /> : <span />}</div>
                            <div className="notification-copy">
                                <div className="notification-meta">
                                    <span className="badge">{formatNotificationType(notification.type)}</span>
                                    <time dateTime={notification.createdAt}>{formatDate(notification.createdAt)}</time>
                                    {notification.senderName && (
                                        <span className="badge badge-accent" title={notification.senderEmail}>
                                            From: {notification.senderName} ({notification.senderEmail})
                                        </span>
                                    )}
                                </div>
                                <h2>{notification.title}</h2>
                                <p>{notification.message}</p>
                                {notification.emailPreviewUrl && (
                                    <div className="notification-email-preview">
                                        <a
                                            href={notification.emailPreviewUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="btn btn-sm btn-outline-primary"
                                            style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "6px" }}
                                        >
                                            <ExternalLink size={14} /> View Email ↗
                                        </a>
                                        <span className="muted" style={{ fontSize: "12px" }}>Captured in test inbox</span>
                                    </div>
                                )}
                            </div>
                            {!notification.isRead && (
                                <button className="btn btn-outline-primary notification-read-action" type="button" onClick={() => markRead(notification._id)} disabled={savingId === notification._id}>
                                    <Check size={16} /> {savingId === notification._id ? "Saving…" : "Mark read"}
                                </button>
                            )}
                        </article>
                    ))}
                </div>
            )}
            {!loading && notifications.length === 100 && <p className="notifications-limit muted">Showing the 100 most recent notifications.</p>}
        </section>
    );
}
