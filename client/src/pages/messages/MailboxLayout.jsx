import { Link, Outlet } from "react-router-dom";
import { PenLine } from "lucide-react";
import { useAuth } from "../../auth/AuthContext.jsx";
import SectionTabs from "../../components/patterns/SectionTabs.jsx";
import { PageHeader } from "../../components/ui";
import { INBOX_PATH } from "./inboxShared.js";
import { canCompose as canComposeFor } from "./messagesShared.js";
import "./Messages.css";

const TABS = [
    { to: INBOX_PATH, label: "Inbox" },
    { to: "/messages/sent", label: "Sent" },
];

/** The mail app: Inbox and Sent as tabs, and a button to write a new message for everyone who can. */
export default function MailboxLayout() {
    const { user } = useAuth();
    const canCompose = canComposeFor(user.permissionRole);

    return (
        <div className="mailbox">
            <PageHeader
                title="Messages"
                description="Notifications and messages sent to you, and what you have sent."
                actions={canCompose && (
                    <Link className="btn btn-primary" to="/messages/new"><PenLine size={16} aria-hidden="true" /> New message</Link>
                )}
            />
            <SectionTabs label="Mailbox" items={TABS} />
            <Outlet />
        </div>
    );
}
