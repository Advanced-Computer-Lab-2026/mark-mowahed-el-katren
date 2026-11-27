import { useLocation, useParams } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { Alert, ErrorState, LoadingState, PageHeader } from "../../components/ui";
import useLoad from "../../hooks/useLoad.js";
import { audienceText, formatDateTime, peopleCount, roleText } from "./messagesShared.js";
import "./Messages.css";

function Delivered({ ok, children }) {
    return ok ? <span className="badge badge-success">{children}</span> : <span className="badge badge-danger">Not delivered</span>;
}

/** One sent message: what it said and whether each person received it. */
export default function MessageDetailPage() {
    const { messageId } = useParams();
    const { search } = useLocation();
    const back = { to: `/messages/sent${search}`, label: "Back to sent" };

    const { data: message, error, reload } = useLoad(
        async (signal) => (await axiosClient.get(`/messages/${messageId}`, { signal })).data.message,
        { key: messageId, fallback: "We could not load this message." },
    );

    if (!message) {
        return (
            <div className="message-reading">
                <PageHeader title="Message" back={back} />
                {error ? <ErrorState message={error} onRetry={reload} /> : <LoadingState label="Loading message..." />}
            </div>
        );
    }

    return (
        <div className="message-reading">
            <PageHeader title={message.subject} back={back} />
            {message.failedCount > 0 && (
                <Alert tone="warning">
                    {peopleCount(message.failedCount)} did not get both the notification and the email. Their rows are marked below.
                </Alert>
            )}

            <div className="message-editor">
                <section className="card message-card" aria-labelledby="message-sent-heading">
                    <h2 id="message-sent-heading">{message.audience === "reply" ? "Reply" : "Message"}</h2>
                    <dl className="message-facts">
                        <div><dt>To</dt><dd>{audienceText(message)} ({peopleCount(message.recipientCount)})</dd></div>
                        <div><dt>Sent by</dt><dd>{message.senderName}</dd></div>
                        <div><dt>Sent</dt><dd>{formatDateTime(message.createdAt)}</dd></div>
                    </dl>
                    <p className="message-body">{message.body}</p>
                </section>

                <section className="card message-card" aria-labelledby="message-recipients-heading">
                    <h2 id="message-recipients-heading">Recipients</h2>
                    <div className="message-table-wrap">
                        <table className="table message-table">
                            <thead>
                                <tr>
                                    <th scope="col">Person</th>
                                    <th scope="col">Role</th>
                                    <th scope="col">Notification</th>
                                    <th scope="col">Email</th>
                                </tr>
                            </thead>
                            <tbody>
                                {message.deliveries.map((delivery) => (
                                    <tr key={delivery.recipient}>
                                        <td>
                                            <strong>{delivery.fullName}</strong>
                                            <small>{[delivery.studentId, delivery.email].filter(Boolean).join(" · ")}</small>
                                        </td>
                                        <td>{roleText(delivery)}</td>
                                        <td><Delivered ok={delivery.notificationCreated}>Delivered</Delivered></td>
                                        <td>
                                            <span className="message-email">
                                                <Delivered ok={delivery.emailSent}>Sent</Delivered>
                                                {delivery.emailPreviewUrl && (
                                                    <a href={delivery.emailPreviewUrl} target="_blank" rel="noreferrer">
                                                        View email <ExternalLink size={13} aria-hidden="true" />
                                                    </a>
                                                )}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </div>
    );
}
