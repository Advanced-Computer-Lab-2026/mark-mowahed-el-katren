import { useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { PenLine } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import SectionTabs from "../../components/patterns/SectionTabs.jsx";
import { Button, PageHeader } from "../../components/ui";
import useLoad from "../../hooks/useLoad.js";
import { INBOX_PATH, NOTIFICATIONS_CHANGED_EVENT } from "./inboxShared.js";
import {
    CONVERSATIONS_CHANGED_EVENT,
    CONVERSATIONS_PATH,
    REPORTS_CHANGED_EVENT,
    REPORTS_PATH,
    REPORT_REVIEW_ROLES,
    canCompose as canComposeFor,
} from "./messagesShared.js";
import NewConversationDialog from "./NewConversationDialog.jsx";
import "./Messages.css";

// A tab name with a teal count, read out as "Conversations (2 unread)".
function countedTab(to, name, count, meaning) {
    const label = count > 0
        ? <>{name} <span className="mail-tab-count"><span className="sr-only">(</span>{count}<span className="sr-only"> {meaning})</span></span></>
        : name;
    return { to, label };
}

/**
 * The mail app: Inbox, Sent and Conversations as tabs. The header button writes a new message
 * (for those who can), or on Conversations starts a conversation with anyone. The conversation list
 * loads here, so the tab's unread count and the Conversations page always agree.
 */
export default function MailboxLayout() {
    const { user } = useAuth();
    const { pathname } = useLocation();
    const [choosingPerson, setChoosingPerson] = useState(false);
    const onConversations = pathname.startsWith(CONVERSATIONS_PATH);
    const canCompose = canComposeFor(user.permissionRole);
    const reviewsReports = REPORT_REVIEW_ROLES.includes(user.permissionRole);
    const conversations = useLoad(
        async (signal) => (await axiosClient.get("/messages/conversations", { signal })).data.conversations,
        { fallback: "We could not load your conversations." },
    );
    const { reload } = conversations;
    const unread = (conversations.data ?? []).filter((conversation) => conversation.unreadCount > 0).length;
    // Staff see how many reported messages wait for review; nobody else loads them.
    const reports = useLoad(
        async (signal) => (reviewsReports ? (await axiosClient.get("/messages/reports", { params: { status: "pending" }, signal })).data.reports : null),
        { key: String(reviewsReports), fallback: "We could not count the reports." },
    );
    const reloadReports = reports.reload;
    const tabs = [
        { to: INBOX_PATH, label: "Inbox" },
        { to: "/messages/sent", label: "Sent" },
        countedTab(CONVERSATIONS_PATH, "Conversations", unread, "unread"),
        ...(reviewsReports ? [countedTab(REPORTS_PATH, "Reports", reports.data?.length ?? 0, "waiting")] : []),
    ];

    // A conversation read or written here, or a new message the bell found, changes the counts.
    useEffect(() => {
        window.addEventListener(CONVERSATIONS_CHANGED_EVENT, reload);
        window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, reload);
        return () => {
            window.removeEventListener(CONVERSATIONS_CHANGED_EVENT, reload);
            window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, reload);
        };
    }, [reload]);

    useEffect(() => {
        window.addEventListener(REPORTS_CHANGED_EVENT, reloadReports);
        return () => window.removeEventListener(REPORTS_CHANGED_EVENT, reloadReports);
    }, [reloadReports]);

    let action = null;
    if (onConversations) {
        action = <Button variant="primary" icon={PenLine} onClick={() => setChoosingPerson(true)}>New conversation</Button>;
    } else if (canCompose) {
        action = <Link className="btn btn-primary" to="/messages/new"><PenLine size={16} aria-hidden="true" /> New message</Link>;
    }

    return (
        <div className="mailbox">
            <PageHeader
                title="Messages"
                description="Notifications and messages sent to you, what you have sent, and your conversations."
                actions={action}
            />
            <SectionTabs label="Mailbox" items={tabs} />
            <Outlet context={{ conversations, openNewConversation: () => setChoosingPerson(true) }} />
            {choosingPerson && <NewConversationDialog onClose={() => setChoosingPerson(false)} />}
        </div>
    );
}
