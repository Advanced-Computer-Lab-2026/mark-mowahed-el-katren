import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MessageSquare } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, Dialog, FormField } from "../../components/ui";
import useLoad from "../../hooks/useLoad.js";
import { PEOPLE_SEARCH_MIN, conversationPath, requestError, roleText } from "./messagesShared.js";

const SEARCH_DELAY_MS = 300;

function personLine(person) {
    return [roleText(person), person.email].filter(Boolean).join(" · ");
}

/**
 * Find any active person by GUC email or name and open the one conversation with them. Choosing
 * someone you already talk to opens that conversation again; the server keeps one per pair.
 */
export default function NewConversationDialog({ onClose }) {
    const navigate = useNavigate();
    const [text, setText] = useState("");
    const [q, setQ] = useState("");
    const [openingId, setOpeningId] = useState("");
    const [openError, setOpenError] = useState("");

    useEffect(() => {
        const timer = window.setTimeout(() => setQ(text.trim()), SEARCH_DELAY_MS);
        return () => window.clearTimeout(timer);
    }, [text]);

    const searching = q.length >= PEOPLE_SEARCH_MIN;
    const results = useLoad(
        async (signal) => (searching ? (await axiosClient.get("/messages/people", { params: { q }, signal })).data.people : null),
        { key: q, fallback: "We could not search for people." },
    );
    const people = results.data;

    async function open(person) {
        setOpeningId(person._id);
        setOpenError("");
        try {
            const { data } = await axiosClient.post("/messages/conversations", { recipientId: person._id });
            // The mailbox layout owning this dialog stays mounted across the move, so close it first.
            onClose();
            navigate(conversationPath(data.conversation._id));
        } catch (error) {
            setOpenError(requestError(error, "We could not open this conversation."));
            setOpeningId("");
        }
    }

    let list;
    if (!searching) {
        list = <p className="muted">Type at least {PEOPLE_SEARCH_MIN} characters of a name or GUC email.</p>;
    } else if (results.error) {
        list = <Alert tone="error">{results.error}</Alert>;
    } else if (!people) {
        list = <p className="muted">Searching...</p>;
    } else if (people.length === 0) {
        list = <p className="muted">Nobody active matches “{q}”.</p>;
    } else {
        list = (
            <ul className="message-people conversation-people" aria-label="Matches">
                {people.map((person) => (
                    <li key={person._id}>
                        <span>
                            <strong>{person.fullName}</strong>
                            <small>{personLine(person)}</small>
                        </span>
                        <Button className="btn-sm" icon={MessageSquare} loading={openingId === person._id} disabled={Boolean(openingId)}
                            onClick={() => open(person)} aria-label={`Message ${person.fullName}`}>
                            Message
                        </Button>
                    </li>
                ))}
            </ul>
        );
    }

    return (
        <Dialog open onClose={onClose} title="New conversation" busy={Boolean(openingId)}
            footer={<Button onClick={onClose} disabled={Boolean(openingId)}>Cancel</Button>}>
            <div className="conversation-finder">
                <FormField label="Find a person" description="Students, advisors, coordinators and administrators with an active account.">
                    <input data-autofocus type="search" value={text} placeholder="Name or GUC email"
                        onChange={(event) => { setText(event.target.value); setOpenError(""); }}
                        onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); setQ(text.trim()); } }} />
                </FormField>
                {openError && <Alert tone="error">{openError}</Alert>}
                {list}
            </div>
        </Dialog>
    );
}
