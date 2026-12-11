import { useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { PenLine } from "lucide-react";
import { useAuth } from "../../auth/AuthContext.jsx";
import SectionTabs from "../../components/patterns/SectionTabs.jsx";
import { Button, PageHeader } from "../../components/ui";
import { INBOX_PATH } from "./inboxShared.js";
import { CONVERSATIONS_PATH, canCompose as canComposeFor } from "./messagesShared.js";
import NewConversationDialog from "./NewConversationDialog.jsx";
import "./Messages.css";

const TABS = [
    { to: INBOX_PATH, label: "Inbox" },
    { to: "/messages/sent", label: "Sent" },
    { to: CONVERSATIONS_PATH, label: "Conversations" },
];

/**
 * The mail app: Inbox, Sent and Conversations as tabs. The header button writes a new message
 * (for those who can), or on Conversations starts a conversation with anyone.
 */
export default function MailboxLayout() {
    const { user } = useAuth();
    const { pathname } = useLocation();
    const [choosingPerson, setChoosingPerson] = useState(false);
    const onConversations = pathname.startsWith(CONVERSATIONS_PATH);
    const canCompose = canComposeFor(user.permissionRole);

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
            <SectionTabs label="Mailbox" items={TABS} />
            <Outlet context={{ openNewConversation: () => setChoosingPerson(true) }} />
            {choosingPerson && <NewConversationDialog onClose={() => setChoosingPerson(false)} />}
        </div>
    );
}
