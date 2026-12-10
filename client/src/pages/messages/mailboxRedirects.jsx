import { Navigate, useLocation, useParams } from "react-router-dom";
import { INBOX_PATH } from "./inboxShared.js";

// Old addresses keep working: the notifications page became the inbox, and the coordinator's
// messages moved under Messages.
export function InboxRedirect() {
    const { search } = useLocation();
    return <Navigate to={`${INBOX_PATH}${search}`} replace />;
}

export function SentRedirect() {
    const { messageId } = useParams();
    const { search } = useLocation();
    return <Navigate to={`/messages/sent${messageId ? `/${messageId}` : ""}${search}`} replace />;
}
