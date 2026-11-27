import { Link } from "react-router-dom";
import { Send } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import { Alert, Button, EmptyState, ErrorState, LoadingState } from "../../components/ui";
import useListQuery from "../../hooks/useListQuery.js";
import { listDate } from "./inboxShared.js";
import MailToolbar, { ExpandingSearch } from "./MailToolbar.jsx";
import { audienceText, canCompose as canComposeFor, peopleCount } from "./messagesShared.js";

const FILTER_KEYS = [];

/** What the signed-in person has sent: a coordinator's messages and anyone's replies, newest first. */
export default function SentPage() {
    const { user } = useAuth();
    const canCompose = canComposeFor(user.permissionRole);
    const query = useListQuery({
        filterKeys: FILTER_KEYS,
        load: async (params, signal) => (await axiosClient.get("/messages", { params, signal })).data.messages,
    });
    const { rows } = query;
    const hasFilters = query.activeCount > 0;
    const count = rows?.length ?? 0;
    const resultLabel = query.initialLoading ? "" : rows ? `${count} sent${hasFilters ? " match" : ""}` : "";

    return (
        <>
            <MailToolbar actions={<ExpandingSearch value={query.searchText} onChange={query.setSearchText} label="Search sent items" placeholder="Search by subject" />}>
                <span className="mail-count" aria-live="polite">{query.refreshing ? "Updating..." : resultLabel}</span>
            </MailToolbar>

            {query.error && rows && (
                <Alert tone="error" action={<Button className="btn-sm" onClick={query.retry}>Try again</Button>}>
                    {query.error} The results below may be out of date.
                </Alert>
            )}

            <section className="card mail-list-card" aria-label="Sent">
                {query.initialLoading ? (
                    <LoadingState label="Loading sent items..." />
                ) : !rows ? (
                    <ErrorState message={query.error} onRetry={query.retry} />
                ) : rows.length === 0 ? (
                    hasFilters
                        ? <EmptyState icon={Send} title="Nothing sent matches this search" description="Change or clear your search." action={<Button onClick={query.clear}>Clear search</Button>} />
                        : <EmptyState
                            icon={Send}
                            title="You haven't sent anything yet"
                            description={canCompose ? "Messages you send and replies you write appear here." : "Replies you write to messages appear here."}
                            action={canCompose && <Link className="btn btn-primary" to="/messages/new">New message</Link>}
                        />
                ) : (
                    <ul className={`mail-list ${query.refreshing ? "is-refreshing" : ""}`} aria-busy={query.refreshing}>
                        {rows.map((message) => (
                            <li key={message._id}>
                                <Link className="mail-row" to={`/messages/sent/${message._id}${query.search}`}>
                                    <span className="mail-row-who">
                                        <span className="sr-only">To </span>{audienceText(message)}
                                    </span>
                                    <span className="mail-row-what">
                                        <span className="mail-row-subject">{message.subject}</span>
                                        {message.preview && <span className="mail-row-preview"> — {message.preview}</span>}
                                    </span>
                                    <span className={`mail-row-tag ${message.failedCount > 0 ? "is-warning" : ""}`}>
                                        {message.failedCount > 0 ? `${message.failedCount} not reached` : peopleCount(message.recipientCount)}
                                    </span>
                                    <time className="mail-row-date" dateTime={message.createdAt}>{listDate(message.createdAt)}</time>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </>
    );
}
