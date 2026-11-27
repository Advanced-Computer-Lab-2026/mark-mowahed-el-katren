import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, CheckCheck, ExternalLink, Inbox, Mail, MailOpen, Reply, Search, Send } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import { Alert, Button, EmptyState, ErrorState, FormField, LoadingState } from "../../components/ui";
import MailToolbar, { ExpandingSearch } from "./MailToolbar.jsx";
import {
    INBOX_PATH,
    NOTIFICATIONS_CHANGED_EVENT,
    announceInboxChange,
    fullDate,
    initials,
    isPersonalMessage,
    listDate,
    preview,
    relatedLink,
    senderName,
    senderRole,
    typeLabel,
} from "./inboxShared.js";
import { BODY_MAX, requestError } from "./messagesShared.js";

const PAGE_LIMIT = 100;
const SEARCH_DELAY_MS = 300;
const SOURCE = "inbox";

function ReplyBox({ item, onClose }) {
    const [body, setBody] = useState("");
    const [error, setError] = useState("");
    const [sending, setSending] = useState(false);
    const [sent, setSent] = useState(null);
    const fieldRef = useRef(null);

    useEffect(() => { fieldRef.current?.focus(); }, []);

    async function send(event) {
        event.preventDefault();
        if (!body.trim()) {
            setError("Write your reply.");
            fieldRef.current?.focus();
            return;
        }
        setSending(true);
        setError("");
        try {
            const { data } = await axiosClient.post(`/messages/${item.relatedResourceId}/reply`, { body: body.trim() });
            setSent(data);
        } catch (requestFailure) {
            setError(requestError(requestFailure, "We could not send your reply."));
        } finally {
            setSending(false);
        }
    }

    if (sent) {
        return (
            <Alert tone="success" onDismiss={onClose}>
                {sent.message} <Link to={`/messages/sent/${sent.sentMessage._id}`}>View it in Sent</Link>
            </Alert>
        );
    }

    return (
        <form className="inbox-reply" noValidate onSubmit={send}>
            <FormField label={`Reply to ${senderName(item)}`} description={`${body.length} of ${BODY_MAX} characters.`} error={error}>
                <textarea ref={fieldRef} rows={5} value={body} maxLength={BODY_MAX} onChange={(event) => { setBody(event.target.value); setError(""); }} />
            </FormField>
            <div className="inbox-reply-actions">
                <Button onClick={onClose} disabled={sending}>Cancel</Button>
                <Button variant="primary" type="submit" icon={Send} loading={sending}>Send reply</Button>
            </div>
        </form>
    );
}

function ReadingPane({ item, permissionRole }) {
    const [replying, setReplying] = useState(false);
    const name = senderName(item);
    const role = senderRole(item);
    const link = relatedLink(item, permissionRole);
    const canReply = isPersonalMessage(item) && item.relatedResourceId && item.sender;

    useEffect(() => { setReplying(false); }, [item._id]);

    return (
        <article className="inbox-reader" aria-labelledby="inbox-reader-title">
            <header className="inbox-reader-head">
                <span className="badge inbox-reader-type">{typeLabel(item)}</span>
                <h2 id="inbox-reader-title">{item.title}</h2>
                <div className="inbox-reader-from">
                    <span className={`inbox-avatar ${item.senderName ? "" : "is-system"}`} aria-hidden="true">
                        {item.senderName ? initials(name) : <Inbox size={16} />}
                    </span>
                    <span>
                        <strong>{name}</strong>
                        <small>{[role, item.senderEmail].filter(Boolean).join(" · ") || "Automatic notification"}</small>
                    </span>
                    <time dateTime={item.createdAt}>{fullDate(item.createdAt)}</time>
                </div>
            </header>

            <p className="inbox-reader-body">{item.message}</p>

            <div className="inbox-reader-actions">
                {canReply && !replying && <Button variant="primary" icon={Reply} onClick={() => setReplying(true)}>Reply</Button>}
                {link && <Link className="btn" to={link}><ExternalLink size={16} aria-hidden="true" /> Open the related page</Link>}
                {item.emailPreviewUrl && (
                    <a className="btn" href={item.emailPreviewUrl} target="_blank" rel="noopener noreferrer">
                        <MailOpen size={16} aria-hidden="true" /> View the email
                    </a>
                )}
            </div>

            {replying && <ReplyBox item={item} onClose={() => setReplying(false)} />}
        </article>
    );
}

/**
 * Everything sent to the signed-in person, newest first: automatic notifications and messages.
 * A full-width list like a mail app; an opened item takes the whole width. Opening an item marks it read.
 */
export default function InboxPage() {
    const { notificationId } = useParams();
    const { user } = useAuth();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const unreadOnly = searchParams.get("filter") === "unread";
    const q = searchParams.get("q") ?? "";
    const search = searchParams.toString() ? `?${searchParams}` : "";

    const [searchText, setSearchText] = useState(q);
    const [items, setItems] = useState(null);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [actionError, setActionError] = useState("");
    const [markingAll, setMarkingAll] = useState(false);
    const [busyId, setBusyId] = useState("");
    const [reloadKey, setReloadKey] = useState(0);
    const [opened, setOpened] = useState({ id: "", item: null, error: "" });
    const autoReadId = useRef("");
    const reload = useCallback(() => setReloadKey((key) => key + 1), []);

    // The search applies after a short pause and lives in the address, so Back and links keep it.
    useEffect(() => {
        if (searchText.trim() === q) return undefined;
        const timer = window.setTimeout(() => {
            const next = new URLSearchParams(searchParams);
            if (searchText.trim()) next.set("q", searchText.trim());
            else next.delete("q");
            setSearchParams(next, { replace: true });
        }, SEARCH_DELAY_MS);
        return () => window.clearTimeout(timer);
    }, [searchText, q, searchParams, setSearchParams]);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setLoadError("");
        axiosClient.get("/notifications", {
            params: { limit: PAGE_LIMIT, ...(unreadOnly && { unreadOnly: "true" }), ...(q && { q }) },
            signal: controller.signal,
        }).then(({ data }) => {
            setItems(data.notifications);
            setUnreadCount(data.unreadCount);
        }).catch((error) => {
            if (!controller.signal.aborted) setLoadError(requestError(error, "We could not load your inbox."));
        }).finally(() => {
            if (!controller.signal.aborted) setLoading(false);
        });
        return () => controller.abort();
    }, [unreadOnly, q, reloadKey]);

    // New items found by the bell, or read state changed there, show here too.
    useEffect(() => {
        function refresh(event) { if (event.detail?.source !== SOURCE) reload(); }
        window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
        return () => window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
    }, [reload]);

    const listed = items?.find((item) => item._id === notificationId);
    const selected = listed ?? (opened.id === notificationId ? opened.item : null);

    // An item that isn't in the current list (filtered out, or older) is fetched on its own.
    useEffect(() => {
        if (!notificationId || listed || !items) return undefined;
        const controller = new AbortController();
        setOpened({ id: notificationId, item: null, error: "" });
        axiosClient.get(`/notifications/${notificationId}`, { signal: controller.signal })
            .then(({ data }) => setOpened({ id: notificationId, item: data.notification, error: "" }))
            .catch((error) => {
                if (!controller.signal.aborted) setOpened({ id: notificationId, item: null, error: requestError(error, "We could not open this message.") });
            });
        return () => controller.abort();
    }, [notificationId, listed, items]);

    function replaceItem(next) {
        setItems((current) => current?.map((item) => (item._id === next._id ? next : item)) ?? current);
        setOpened((current) => (current.id === next._id ? { ...current, item: next } : current));
    }

    // Opening an unread item reads it, once per opening. It's not an action of its own, so no popup.
    useEffect(() => {
        if (!selected || selected.isRead || autoReadId.current === selected._id) return;
        autoReadId.current = selected._id;
        axiosClient.patch(`/notifications/${selected._id}/read`, null, { feedback: false }).then(({ data }) => {
            replaceItem(data.notification);
            setUnreadCount((count) => Math.max(0, count - 1));
            announceInboxChange(SOURCE);
        }).catch(() => { autoReadId.current = ""; });
    }, [selected]);

    useEffect(() => { if (!notificationId) autoReadId.current = ""; }, [notificationId]);

    function closeReader() {
        navigate(`${INBOX_PATH}${search}`);
    }

    async function markUnread() {
        setBusyId(selected._id);
        setActionError("");
        try {
            const { data } = await axiosClient.patch(`/notifications/${selected._id}/unread`);
            replaceItem(data.notification);
            setUnreadCount((count) => count + 1);
            announceInboxChange(SOURCE);
            closeReader();
        } catch (error) {
            setActionError(requestError(error, "We could not mark this as unread."));
        } finally {
            setBusyId("");
        }
    }

    async function markAllRead() {
        setMarkingAll(true);
        setActionError("");
        try {
            await axiosClient.patch("/notifications/read-all");
            announceInboxChange(SOURCE);
            reload();
        } catch (error) {
            setActionError(requestError(error, "We could not mark your inbox as read."));
        } finally {
            setMarkingAll(false);
        }
    }

    function setFilter(unread) {
        const next = new URLSearchParams(searchParams);
        if (unread) next.set("filter", "unread");
        else next.delete("filter");
        setSearchParams(next, { replace: true });
    }

    const filtered = unreadOnly || q;
    let list;
    if (!items) {
        list = loadError ? <ErrorState message={loadError} onRetry={reload} /> : <LoadingState label="Loading your inbox..." />;
    } else if (items.length === 0) {
        list = q
            ? <EmptyState icon={Search} title="Nothing matches this search" description="Try other words, or clear the search." action={<Button onClick={() => setSearchText("")}>Clear search</Button>} />
            : unreadOnly
                ? <EmptyState icon={CheckCheck} title="You're all caught up" description="You have no unread messages." />
                : <EmptyState icon={Inbox} title="Your inbox is empty" description="Notifications and messages sent to you appear here." />;
    } else {
        list = (
            <ul className={`mail-list ${loading ? "is-refreshing" : ""}`} aria-busy={loading}>
                {items.map((item) => (
                    <li key={item._id}>
                        <Link className={`mail-row ${item.isRead ? "" : "is-unread"}`} to={`${INBOX_PATH}/${item._id}${search}`}>
                            <span className="inbox-dot" aria-hidden="true" />
                            <span className="mail-row-who">{senderName(item)}</span>
                            <span className="mail-row-what">
                                <span className="mail-row-subject">{!item.isRead && <span className="sr-only">Unread: </span>}{item.title}</span>
                                <span className="mail-row-preview"> — {preview(item.message, 200)}</span>
                            </span>
                            <span className="mail-row-tag">{typeLabel(item)}</span>
                            <time className="mail-row-date" dateTime={item.createdAt}>{listDate(item.createdAt)}</time>
                        </Link>
                    </li>
                ))}
            </ul>
        );
    }

    const alerts = (
        <>
            {actionError && <Alert tone="error" onDismiss={() => setActionError("")}>{actionError}</Alert>}
            {loadError && items && <Alert tone="error" action={<Button className="btn-sm" onClick={reload}>Try again</Button>}>{loadError} This list may be out of date.</Alert>}
        </>
    );

    // An open item takes the whole width, with a way back to the list above it.
    if (notificationId) {
        return (
            <>
                {alerts}
                <MailToolbar
                    actions={selected && <Button className="btn-sm" icon={Mail} loading={busyId === selected._id} onClick={markUnread}>Mark as unread</Button>}
                >
                    <Link className="btn btn-sm" to={`${INBOX_PATH}${search}`}><ArrowLeft size={16} aria-hidden="true" /> Back to inbox</Link>
                </MailToolbar>
                <section className="card mail-open" aria-label="Message">
                    {selected ? (
                        <ReadingPane item={selected} permissionRole={user.permissionRole} />
                    ) : opened.error && opened.id === notificationId ? (
                        <ErrorState message={opened.error} />
                    ) : (
                        <LoadingState label="Opening..." />
                    )}
                </section>
            </>
        );
    }

    return (
        <>
            {alerts}
            <MailToolbar
                actions={(
                    <>
                        <Button variant="tertiary" className="btn-sm" icon={CheckCheck} loading={markingAll} disabled={unreadCount === 0} onClick={markAllRead}>Mark all as read</Button>
                        <ExpandingSearch value={searchText} onChange={setSearchText} label="Search your inbox" placeholder="Search subject, text or sender" />
                    </>
                )}
            >
                <div className="mail-filter" role="group" aria-label="Show">
                    <Button className="btn-sm" aria-pressed={!unreadOnly} onClick={() => setFilter(false)}>All</Button>
                    <Button className="btn-sm" aria-pressed={unreadOnly} onClick={() => setFilter(true)}>
                        Unread{unreadCount > 0 && ` (${unreadCount})`}
                    </Button>
                </div>
            </MailToolbar>
            <section className="card mail-list-card" aria-label="Inbox">
                {list}
                {items?.length === PAGE_LIMIT && <p className="muted mail-limit">Showing the {PAGE_LIMIT} most recent{filtered ? " matches" : ""}.</p>}
            </section>
        </>
    );
}
