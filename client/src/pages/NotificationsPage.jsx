import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Bell, Check, CheckCheck, ExternalLink } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import { NOTIFICATIONS_CHANGED_EVENT } from "../components/NotificationBell.jsx";
import { Alert, Button, EmptyState, ErrorState, LoadingState, PageHeader } from "../components/ui";
import "./NotificationsPage.css";

const PAGE_LIMIT = 100;

function formatType(type) {
    const text = type.replaceAll("_", " ");
    return text.charAt(0).toUpperCase() + text.slice(1);
}

function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function requestError(error, fallback) {
    return error.response?.data?.message || (error.response ? fallback : "We could not reach the server.");
}

export default function NotificationsPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const unreadOnly = searchParams.get("filter") === "unread";
    const listRef = useRef(null);
    const [notifications, setNotifications] = useState(null);
    const [unreadCount, setUnreadCount] = useState(0);
    const [refreshing, setRefreshing] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [actionError, setActionError] = useState("");
    const [savingId, setSavingId] = useState("");
    const [markingAll, setMarkingAll] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);
    const reload = useCallback(() => setReloadKey((key) => key + 1), []);

    useEffect(() => {
        const controller = new AbortController();

        async function load() {
            setRefreshing(true);
            setLoadError("");
            try {
                const { data } = await axiosClient.get("/notifications", {
                    params: { limit: PAGE_LIMIT, ...(unreadOnly ? { unreadOnly: "true" } : {}) },
                    signal: controller.signal,
                });
                setNotifications(data.notifications);
                setUnreadCount(data.unreadCount);
            } catch (error) {
                if (!controller.signal.aborted) setLoadError(requestError(error, "We could not load your notifications."));
            } finally {
                if (!controller.signal.aborted) setRefreshing(false);
            }
        }

        load();
        return () => controller.abort();
    }, [reloadKey, unreadOnly]);

    function setFilter(unread) {
        setActionError("");
        setSearchParams(unread ? { filter: "unread" } : {}, { replace: true });
    }

    async function markRead(id) {
        setSavingId(id);
        setActionError("");
        try {
            const { data } = await axiosClient.patch(`/notifications/${id}/read`);
            setNotifications((current) => current
                .map((item) => (item._id === id ? data.notification : item))
                .filter((item) => !unreadOnly || !item.isRead));
            setUnreadCount((current) => Math.max(0, current - 1));
            window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
            // The button is gone now, so keep the keyboard in the list.
            requestAnimationFrame(() => listRef.current?.focus());
        } catch (error) {
            setActionError(requestError(error, "We could not mark this notification as read."));
        } finally {
            setSavingId("");
        }
    }

    async function markAllRead() {
        setMarkingAll(true);
        setActionError("");
        try {
            await axiosClient.patch("/notifications/read-all");
            window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
            reload();
        } catch (error) {
            setActionError(requestError(error, "We could not mark your notifications as read."));
        } finally {
            setMarkingAll(false);
        }
    }

    return (
        <div className="notifications-page">
            <PageHeader
                title="Notifications"
                description={notifications ? `${unreadCount} unread` : undefined}
                actions={<Button icon={CheckCheck} loading={markingAll} disabled={unreadCount === 0} onClick={markAllRead}>Mark all as read</Button>}
            />
            {actionError && <Alert tone="error" onDismiss={() => setActionError("")}>{actionError}</Alert>}
            {loadError && notifications && <Alert tone="error" action={<Button className="btn-sm" onClick={reload}>Try again</Button>}>{loadError} This list may be out of date.</Alert>}

            <div className="notifications-filter" role="group" aria-label="Show">
                <Button variant={unreadOnly ? "secondary" : "outline"} aria-pressed={!unreadOnly} onClick={() => setFilter(false)}>All</Button>
                <Button variant={unreadOnly ? "outline" : "secondary"} aria-pressed={unreadOnly} onClick={() => setFilter(true)}>Unread</Button>
            </div>

            {!notifications ? (
                loadError ? <ErrorState message={loadError} onRetry={reload} /> : <LoadingState label="Loading your notifications..." />
            ) : notifications.length === 0 ? (
                <div className="card">
                    {unreadOnly
                        ? <EmptyState icon={CheckCheck} title="You're all caught up" description="You have no unread notifications." />
                        : <EmptyState icon={Bell} title="No notifications yet" description="Updates for your account appear here." />}
                </div>
            ) : (
                <ul className={`notifications-list ${refreshing ? "is-refreshing" : ""}`} ref={listRef} tabIndex={-1} aria-busy={refreshing}>
                    {notifications.map((notification) => (
                        <li className={`card notification-card ${notification.isRead ? "" : "notification-unread"}`} key={notification._id}>
                            <div className="notification-copy">
                                <div className="notification-meta">
                                    {!notification.isRead && <span className="badge badge-accent">Unread</span>}
                                    <span>{formatType(notification.type)}</span>
                                    <time dateTime={notification.createdAt}>{formatDate(notification.createdAt)}</time>
                                </div>
                                <h2>{notification.title}</h2>
                                <p>{notification.message}</p>
                                {notification.senderName && <small>From {notification.senderName} ({notification.senderEmail})</small>}
                                {notification.emailPreviewUrl && (
                                    <a className="notification-email" href={notification.emailPreviewUrl} target="_blank" rel="noopener noreferrer">
                                        View the email <ExternalLink size={13} aria-hidden="true" />
                                    </a>
                                )}
                            </div>
                            {!notification.isRead && (
                                <Button className="btn-sm" icon={Check} loading={savingId === notification._id} onClick={() => markRead(notification._id)} aria-label={`Mark "${notification.title}" as read`}>Mark read</Button>
                            )}
                        </li>
                    ))}
                </ul>
            )}
            {notifications?.length === PAGE_LIMIT && <p className="muted notifications-limit">Showing the {PAGE_LIMIT} most recent notifications.</p>}
        </div>
    );
}
