import { useEffect } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import { CheckCheck, MessagesSquare, PenLine } from "lucide-react";
import { useAuth } from "../../auth/AuthContext.jsx";
import { Alert, Button, EmptyState, ErrorState, LoadingState } from "../../components/ui";
import { listDate, preview } from "./inboxShared.js";
import MailToolbar from "./MailToolbar.jsx";
import { conversationBlockedText, conversationPath, roleText } from "./messagesShared.js";

const LIST_LIMIT = 100;

function lastLine(conversation, userId) {
    const last = conversation.lastMessage;
    if (!last) return "No messages yet";
    return `${String(last.sender) === String(userId) ? "You: " : ""}${preview(last.body, 200)}`;
}

function rowTag(conversation) {
    const blocked = conversationBlockedText(conversation);
    if (blocked) return { text: blocked, warning: true };
    if (conversation.unreadCount > 0) return { text: `${conversation.unreadCount} new`, warning: false };
    return { text: conversation.peer ? roleText(conversation.peer) : "", warning: false };
}

/**
 * The signed-in person's two-person conversations, most recently active first, as a full-width
 * list like the Inbox. Unread counts come from the server, so they survive a refresh.
 */
export default function ConversationsPage() {
    const { user } = useAuth();
    // The mailbox loads the list, so this page and the tab's unread count share it.
    const { conversations, openNewConversation } = useOutletContext();
    const [searchParams, setSearchParams] = useSearchParams();
    const unreadOnly = searchParams.get("filter") === "unread";
    const search = searchParams.toString() ? `?${searchParams}` : "";

    const { reload } = conversations;

    // Coming back to the tab shows the latest, keeping the earlier list on screen meanwhile.
    useEffect(() => { reload(); }, [reload]);
    const all = conversations.data;
    const unreadTotal = (all ?? []).filter((conversation) => conversation.unreadCount > 0).length;
    const rows = unreadOnly ? all?.filter((conversation) => conversation.unreadCount > 0) : all;

    function setFilter(unread) {
        const next = new URLSearchParams(searchParams);
        if (unread) next.set("filter", "unread");
        else next.delete("filter");
        setSearchParams(next, { replace: true });
    }

    let list;
    if (!rows) {
        list = conversations.error
            ? <ErrorState message={conversations.error} onRetry={conversations.reload} />
            : <LoadingState label="Loading your conversations..." />;
    } else if (rows.length === 0) {
        list = unreadOnly
            ? <EmptyState icon={CheckCheck} title="You're all caught up" description="No conversation has unread messages." />
            : <EmptyState
                icon={MessagesSquare}
                title="No conversations yet"
                description="Write to any student, advisor, coordinator or administrator. Your conversations appear here."
                action={<Button variant="primary" icon={PenLine} onClick={openNewConversation}>New conversation</Button>}
            />;
    } else {
        list = (
            <ul className="mail-list">
                {rows.map((conversation) => {
                    const unread = conversation.unreadCount > 0;
                    const tag = rowTag(conversation);
                    return (
                        <li key={conversation._id}>
                            <Link className={`mail-row ${unread ? "is-unread" : ""}`} to={`${conversationPath(conversation._id)}${search}`}>
                                <span className="inbox-dot" aria-hidden="true" />
                                <span className="mail-row-who">{conversation.peer?.fullName ?? "Unknown person"}</span>
                                <span className="mail-row-what">
                                    {unread && <span className="sr-only">{conversation.unreadCount} unread: </span>}
                                    <span className="mail-row-preview">{lastLine(conversation, user._id)}</span>
                                </span>
                                <span className={`mail-row-tag ${tag.warning ? "is-warning" : ""}`}>{tag.text}</span>
                                <time className="mail-row-date" dateTime={conversation.lastMessageAt ?? undefined}>
                                    {conversation.lastMessageAt ? listDate(conversation.lastMessageAt) : ""}
                                </time>
                            </Link>
                        </li>
                    );
                })}
            </ul>
        );
    }

    return (
        <>
            {conversations.error && all && (
                <Alert tone="error" action={<Button className="btn-sm" onClick={conversations.reload}>Try again</Button>}>
                    {conversations.error} This list may be out of date.
                </Alert>
            )}
            <MailToolbar>
                <div className="mail-filter" role="group" aria-label="Show">
                    <Button className="btn-sm" aria-pressed={!unreadOnly} onClick={() => setFilter(false)}>All</Button>
                    <Button className="btn-sm" aria-pressed={unreadOnly} onClick={() => setFilter(true)}>
                        Unread{unreadTotal > 0 && ` (${unreadTotal})`}
                    </Button>
                </div>
            </MailToolbar>
            <section className="card mail-list-card" aria-label="Conversations">
                {list}
                {all?.length === LIST_LIMIT && <p className="muted mail-limit">Showing the {LIST_LIMIT} most recent conversations.</p>}
            </section>
        </>
    );
}
