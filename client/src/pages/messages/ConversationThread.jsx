import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowLeft, Ban, Flag, Send, Undo2 } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import { Alert, Button, ErrorState, FormField, IconButton, LoadingState, useConfirm } from "../../components/ui";
import { announceInboxChange, initials } from "./inboxShared.js";
import MailToolbar from "./MailToolbar.jsx";
import {
    BODY_MAX,
    CONVERSATIONS_PATH,
    announceConversationsChange,
    announceReportsChange,
    conversationBlockedText,
    formatDateTime,
    requestError,
    roleText,
} from "./messagesShared.js";
import ReportMessageDialog from "./ReportMessageDialog.jsx";

// New messages from the other person show up while the conversation is open and the tab visible.
const POLL_MS = 15000;
// How close to the newest message counts as "reading the end", so new ones scroll into view.
const NEAR_END_PX = 80;

const SOURCE = "conversation";

const EMPTY_THREAD = { id: "", conversation: null, messages: [], hasMore: false, error: "" };

function byTime(a, b) {
    return new Date(a.createdAt) - new Date(b.createdAt) || (a._id < b._id ? -1 : 1);
}

/** Adds messages that aren't on screen yet, keeping time order. */
function mergeMessages(current, incoming) {
    const byId = new Map(current.map((message) => [message._id, message]));
    incoming.forEach((message) => byId.set(message._id, message));
    return [...byId.values()].sort(byTime);
}

function closedText(conversation) {
    if (conversation.blockedByMe) return "You blocked this person, so neither of you can send new messages. Unblock them above to write again; earlier messages stay here.";
    if (conversation.blockedYou) return "This person has blocked direct messages from you. Earlier messages stay here.";
    return "This person's account is no longer active, so they can't receive new messages. Earlier messages stay here.";
}

function ReplyForm({ conversationId, peerName, onSent, onRefused }) {
    const [body, setBody] = useState("");
    const [error, setError] = useState("");
    const [sending, setSending] = useState(false);
    const fieldRef = useRef(null);

    async function send(event) {
        event.preventDefault();
        if (!body.trim()) {
            setError("Write a message.");
            fieldRef.current?.focus();
            return;
        }
        setSending(true);
        setError("");
        try {
            const { data } = await axiosClient.post(`/messages/conversations/${conversationId}/messages`, { body: body.trim() });
            setBody("");
            onSent(data.message);
        } catch (requestFailure) {
            setError(requestError(requestFailure, "We could not send your message."));
            // Blocked or deactivated since the page opened: reload so the page says why.
            if ([403, 409].includes(requestFailure.response?.status)) onRefused();
        } finally {
            setSending(false);
            fieldRef.current?.focus();
        }
    }

    function onKeyDown(event) {
        if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            event.currentTarget.form.requestSubmit();
        }
    }

    return (
        <form className="conversation-reply" noValidate onSubmit={send}>
            <FormField label={`Message ${peerName}`} description={`${body.length} of ${BODY_MAX} characters. Ctrl+Enter sends.`} error={error}>
                <textarea ref={fieldRef} rows={3} value={body} maxLength={BODY_MAX} onKeyDown={onKeyDown}
                    onChange={(event) => { setBody(event.target.value); setError(""); }} />
            </FormField>
            <div className="conversation-reply-actions">
                <Button variant="primary" type="submit" icon={Send} loading={sending}>Send</Button>
            </div>
        </form>
    );
}

/**
 * One two-person conversation, oldest message at the top and the newest at the bottom, with a box
 * to reply. Opening it marks it read for the signed-in person only. The server checks membership,
 * so someone else's conversation shows "not found".
 */
export default function ConversationThread() {
    const { conversationId } = useParams();
    const { search } = useLocation();
    const { user } = useAuth();
    const confirm = useConfirm();
    const [thread, setThread] = useState(EMPTY_THREAD);
    const [blocking, setBlocking] = useState(false);
    const [actionError, setActionError] = useState("");
    const [reporting, setReporting] = useState(null);
    // Reported in this visit; the server refuses a second report of the same message anyway.
    const [reportedIds, setReportedIds] = useState(() => new Set());
    const [reloadKey, setReloadKey] = useState(0);
    const [loadingOlder, setLoadingOlder] = useState(false);
    const [olderError, setOlderError] = useState("");
    const listRef = useRef(null);
    // What the next render should do with the scroll position: "end", or keep the reader's place.
    const scrollPlan = useRef("end");
    const readingId = useRef("");
    const reload = useCallback(() => setReloadKey((key) => key + 1), []);
    const backTo = `${CONVERSATIONS_PATH}${search}`;

    const current = thread.id === conversationId ? thread : EMPTY_THREAD;
    const { conversation, messages } = current;
    const loaded = Boolean(conversation);

    useEffect(() => {
        const controller = new AbortController();
        setOlderError("");
        axiosClient.get(`/messages/conversations/${conversationId}`, { signal: controller.signal })
            .then(({ data }) => {
                scrollPlan.current = "end";
                setThread({ id: conversationId, conversation: data.conversation, messages: data.messages, hasMore: data.hasMore, error: "" });
            })
            .catch((error) => {
                if (!controller.signal.aborted) setThread({ ...EMPTY_THREAD, id: conversationId, error: requestError(error, "We could not open this conversation.") });
            });
        return () => controller.abort();
    }, [conversationId, reloadKey]);

    // Checks for new messages now and then; the reader's place is kept unless they were at the end.
    useEffect(() => {
        if (!loaded) return undefined;
        const timer = window.setInterval(() => {
            if (document.visibilityState !== "visible") return;
            axiosClient.get(`/messages/conversations/${conversationId}`).then(({ data }) => {
                const list = listRef.current;
                const atEnd = !list || list.scrollHeight - list.scrollTop - list.clientHeight < NEAR_END_PX;
                if (atEnd) scrollPlan.current = "end";
                setThread((previous) => (previous.id === conversationId
                    ? { ...previous, conversation: data.conversation, messages: mergeMessages(previous.messages, data.messages) }
                    : previous));
            }).catch(() => {});
        }, POLL_MS);
        return () => window.clearInterval(timer);
    }, [conversationId, loaded]);

    // Reading the conversation clears its unread count, and the server also reads the inbox
    // notifications its messages created. It isn't an action of its own, so no popup.
    useEffect(() => {
        if (!conversation || conversation.unreadCount === 0 || readingId.current === conversation._id) return;
        readingId.current = conversation._id;
        axiosClient.post(`/messages/conversations/${conversation._id}/read`, null, { feedback: false })
            .then(({ data }) => {
                setThread((previous) => (previous.conversation?._id === conversation._id
                    ? { ...previous, conversation: { ...previous.conversation, unreadCount: 0 } }
                    : previous));
                announceConversationsChange(SOURCE);
                if (data.notificationsRead > 0) announceInboxChange(SOURCE);
            })
            .finally(() => { readingId.current = ""; });
    }, [conversation]);

    useLayoutEffect(() => {
        const list = listRef.current;
        if (!list) return;
        const plan = scrollPlan.current;
        if (plan === "end") list.scrollTop = list.scrollHeight;
        else if (plan) list.scrollTop = list.scrollHeight - plan.fromEnd;
        scrollPlan.current = null;
    }, [messages]);

    async function loadOlder() {
        setLoadingOlder(true);
        setOlderError("");
        try {
            const { data } = await axiosClient.get(`/messages/conversations/${conversationId}`, { params: { before: messages[0]._id } });
            const list = listRef.current;
            // Earlier messages go above, so keep the same distance from the bottom.
            scrollPlan.current = list ? { fromEnd: list.scrollHeight - list.scrollTop } : null;
            setThread((previous) => ({ ...previous, messages: mergeMessages(previous.messages, data.messages), hasMore: data.hasMore }));
        } catch (error) {
            setOlderError(requestError(error, "We could not load earlier messages."));
        } finally {
            setLoadingOlder(false);
        }
    }

    // Blocking stops new messages both ways; the history stays. Unblocking needs no confirmation.
    async function changeBlock(block) {
        const peer = conversation.peer;
        if (block) {
            const confirmed = await confirm({
                title: `Block ${peer.fullName}?`,
                message: "Neither of you will be able to send new messages here. Earlier messages stay, and you can unblock them at any time. They aren't told.",
                confirmLabel: "Block",
                danger: true,
            });
            if (!confirmed) return;
        }
        setBlocking(true);
        setActionError("");
        try {
            if (block) await axiosClient.put(`/messages/blocks/${peer._id}`);
            else await axiosClient.delete(`/messages/blocks/${peer._id}`);
            reload();
            announceConversationsChange(SOURCE);
        } catch (error) {
            setActionError(requestError(error, block ? "We could not block this person." : "We could not unblock this person."));
        } finally {
            setBlocking(false);
        }
    }

    function markReported(messageId) {
        setReporting(null);
        setReportedIds((current) => new Set(current).add(messageId));
        announceReportsChange();
    }

    function addSent(message) {
        scrollPlan.current = "end";
        setThread((previous) => ({ ...previous, messages: mergeMessages(previous.messages, [message]) }));
    }

    const blockAction = conversation?.peer && (conversation.blockedByMe
        ? <Button className="btn-sm" icon={Undo2} loading={blocking} onClick={() => changeBlock(false)}>Unblock</Button>
        : <Button className="btn-sm" icon={Ban} loading={blocking} onClick={() => changeBlock(true)}>Block</Button>);

    const toolbar = (
        <MailToolbar actions={blockAction}>
            <Link className="btn btn-sm" to={backTo}><ArrowLeft size={16} aria-hidden="true" /> Back to conversations</Link>
        </MailToolbar>
    );

    if (!conversation) {
        return (
            <>
                {toolbar}
                <section className="card mail-open" aria-label="Conversation">
                    {current.error
                        ? <ErrorState message={current.error} onRetry={reload} />
                        : <LoadingState label="Opening the conversation..." />}
                </section>
            </>
        );
    }

    const peer = conversation.peer;
    const peerName = peer?.fullName ?? "Unknown person";
    const closed = conversationBlockedText(conversation);

    return (
        <>
            {actionError && <Alert tone="error" onDismiss={() => setActionError("")}>{actionError}</Alert>}
            {toolbar}
            <section className="card mail-open conversation" aria-labelledby="conversation-title">
                <header className="conversation-head">
                    <span className="inbox-avatar" aria-hidden="true">{initials(peerName)}</span>
                    <span className="conversation-peer">
                        <h2 id="conversation-title">{peerName}</h2>
                        <small>{[peer && roleText(peer), peer?.email].filter(Boolean).join(" · ")}</small>
                    </span>
                    {closed && <span className="badge badge-warning">{closed}</span>}
                </header>

                <div className="conversation-scroll" ref={listRef}>
                    {current.hasMore && (
                        <div className="conversation-older">
                            <Button className="btn-sm" loading={loadingOlder} onClick={loadOlder}>Load earlier messages</Button>
                        </div>
                    )}
                    {olderError && <Alert tone="error" onDismiss={() => setOlderError("")}>{olderError}</Alert>}
                    {messages.length === 0 ? (
                        <p className="muted conversation-empty">No messages yet. Write the first one below.</p>
                    ) : (
                        <ol className="conversation-messages" role="log" aria-label={`Messages with ${peerName}`}>
                            {messages.map((message) => {
                                const mine = String(message.sender) === String(user._id);
                                return (
                                    <li key={message._id} className={`conversation-message ${mine ? "is-mine" : ""}`}>
                                        <div className="conversation-message-meta">
                                            <strong>{mine ? "You" : message.senderName}</strong>
                                            <span className="conversation-message-end">
                                                <time dateTime={message.createdAt}>{formatDateTime(message.createdAt)}</time>
                                                {!mine && (reportedIds.has(message._id)
                                                    ? <span className="conversation-reported">Reported</span>
                                                    : <IconButton icon={Flag} size={14} label={`Report this message from ${message.senderName}`} onClick={() => setReporting(message)} />)}
                                            </span>
                                        </div>
                                        <p className="conversation-message-body">{message.body}</p>
                                    </li>
                                );
                            })}
                        </ol>
                    )}
                </div>

                {conversation.canSend ? (
                    <ReplyForm conversationId={conversation._id} peerName={peerName} onSent={addSent} onRefused={reload} />
                ) : (
                    <div className="conversation-closed">
                        <Alert tone="warning">{closedText(conversation)}</Alert>
                    </div>
                )}
            </section>
            {reporting && <ReportMessageDialog message={reporting} onClose={() => setReporting(null)} onReported={markReported} />}
        </>
    );
}
