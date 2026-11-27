import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ArrowRight, Bell, Check, CheckCheck, ExternalLink } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";
import { notificationDestination } from "./notificationDestinations.js";
import axiosClient from "../api/axiosClient.js";
import { NOTIFICATIONS_CHANGED_EVENT } from "../components/NotificationBell.jsx";
import { Alert, Button, EmptyState, ErrorState, LoadingState, PageHeader } from "../components/ui";
import useReturnLink from "../hooks/useReturnLink.js";
import "./NotificationsPage.css";

const PAGE_LIMIT = 50;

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
    const returnLink = useReturnLink();
    const location = useLocation();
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
    const { user } = useAuth();
    // Older pages are appended on request; the first page reloads with the filter.
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(false);
    const [loadingOlder, setLoadingOlder] = useState(false);
    const [olderError, setOlderError] = useState("");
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
                setPage(1);
                setHasMore(Boolean(data.hasMore));
                setOlderError("");
            } catch (error) {
                if (!controller.signal.aborted) setLoadError(requestError(error, "We could not load your notifications."));
            } finally {
                if (!controller.signal.aborted) setRefreshing(false);
            }
        }

        load();
        return () => controller.abort();
    }, [reloadKey, unreadOnly]);

    async function loadOlder() {
        setLoadingOlder(true);
        setOlderError("");
        try {
            const next = page + 1;
            const { data } = await axiosClient.get("/notifications", {
                params: { limit: PAGE_LIMIT, page: next, ...(unreadOnly ? { unreadOnly: "true" } : {}) },
            });
            // A notification may shift pages if a new one arrived; never show it twice.
            setNotifications((current) => {
                const seen = new Set(current.map((item) => item._id));
                return [...current, ...data.notifications.filter((item) => !seen.has(item._id))];
            });
            setUnreadCount(data.unreadCount);
            setPage(next);
            setHasMore(Boolean(data.hasMore));
        } catch (error) {
            setOlderError(requestError(error, "We could not load older notifications."));
        } finally {
            setLoadingOlder(false);
        }
    }

    function setFilter(unread) {
        setActionError("");
        // Keep where the page was opened from, so "Back to ..." still returns there.
        setSearchParams(unread ? { filter: "unread" } : {}, { replace: true, state: location.state });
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
                back={returnLink}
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
                                {notification.senderName && <small>From {notification.senderName}{notification.senderEmail ? ` (${notification.senderEmail})` : ""}</small>}
                                {(() => {
                                    const destination = notificationDestination(notification, user?.permissionRole);
                                    return destination && (
                                        <Link className="notification-open" to={destination.to}>
                                            {destination.label} <ArrowRight size={13} aria-hidden="true" />
                                        </Link>
                                    );
                                })()}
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
            {notifications && notifications.length > 0 && (
                <div className="notifications-more">
                    {olderError && <Alert tone="error">{olderError}</Alert>}
                    {hasMore
                        ? <Button loading={loadingOlder} onClick={loadOlder}>Show older notifications</Button>
                        : <p className="muted">{notifications.length === 1 ? "This is your only notification." : `All ${notifications.length} notifications are shown.`}</p>}
                </div>
            )}
        </div>
    );
}
