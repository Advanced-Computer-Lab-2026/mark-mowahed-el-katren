import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, Send, X } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import FormActions from "../../components/patterns/FormActions.jsx";
import { Alert, Button, FormField, IconButton, PageHeader, useConfirm } from "../../components/ui";
import useLoad from "../../hooks/useLoad.js";
import useUnsavedChanges from "../../hooks/useUnsavedChanges.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import { BODY_MAX, SELECTED_MAX, SUBJECT_MAX, audienceOptionsFor, peopleCount, recipientHint, requestError, roleText } from "./messagesShared.js";
import "./Messages.css";

const EMPTY_FORM = { audience: "", advisorId: "", people: [], subject: "", body: "" };
const SEARCH_DELAY_MS = 300;

function validate(form, choosesAdvisor) {
    const errors = {};
    if (!form.audience) errors.audience = "Choose who receives the message.";
    if (form.audience === "advisor_students" && choosesAdvisor && !form.advisorId) errors.advisorId = "Choose an advisor.";
    if (form.audience === "selected" && form.people.length === 0) errors.people = "Add at least one person.";
    if (!form.subject.trim()) errors.subject = "Enter a subject.";
    if (!form.body.trim()) errors.body = "Write the message.";
    return errors;
}

function buildPayload(form, choosesAdvisor) {
    return {
        audience: form.audience,
        subject: form.subject.trim(),
        body: form.body.trim(),
        ...(form.audience === "advisor_students" && choosesAdvisor && { advisorId: form.advisorId }),
        ...(form.audience === "selected" && { recipientIds: form.people.map((person) => person._id) }),
    };
}

function personLine(person) {
    return [roleText(person), person.studentId, person.email].filter(Boolean).join(" · ");
}

/** Search the people this sender may write to, and keep a list of the ones chosen. */
function PeoplePicker({ people, error, onChange, hint }) {
    const [text, setText] = useState("");
    const [q, setQ] = useState("");
    const chosenIds = new Set(people.map((person) => person._id));
    const full = people.length >= SELECTED_MAX;

    useEffect(() => {
        const timer = window.setTimeout(() => setQ(text.trim()), SEARCH_DELAY_MS);
        return () => window.clearTimeout(timer);
    }, [text]);

    const results = useLoad(
        async (signal) => (await axiosClient.get("/messages/recipients", { params: q ? { q } : {}, signal })).data.people,
        { key: q, fallback: "We could not search for people." },
    );
    const matches = (results.data ?? []).filter((person) => !chosenIds.has(person._id));

    return (
        <div className="message-picker">
            <FormField
                label="Find people"
                required
                description={`${hint} Search by name, email or student ID. Up to ${SELECTED_MAX}.`}
                error={error}
            >
                <input type="search" value={text} placeholder="Start typing a name"
                    onChange={(event) => setText(event.target.value)}
                    // Enter searches at once instead of sending the message.
                    onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); setQ(text.trim()); } }} />
            </FormField>

            {results.error && <Alert tone="error">{results.error}</Alert>}

            <div className="message-picker-columns">
                <section aria-labelledby="message-picker-results">
                    <h3 id="message-picker-results">{q ? "Matches" : "People"}</h3>
                    {results.error ? (
                        <p className="muted">Nobody to show.</p>
                    ) : !results.data ? (
                        <p className="muted">Searching...</p>
                    ) : matches.length === 0 ? (
                        <p className="muted">{q ? "Nobody else matches." : "Everyone shown is already chosen."}</p>
                    ) : (
                        <ul className="message-people">
                            {matches.map((person) => (
                                <li key={person._id}>
                                    <span>
                                        <strong>{person.fullName}</strong>
                                        <small>{personLine(person)}</small>
                                    </span>
                                    <Button className="btn-sm" icon={Plus} disabled={full} onClick={() => onChange([...people, person])} aria-label={`Add ${person.fullName}`}>Add</Button>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>

                <section aria-labelledby="message-picker-chosen">
                    <h3 id="message-picker-chosen">Chosen ({people.length})</h3>
                    {people.length === 0 ? (
                        <p className="muted">Nobody yet.</p>
                    ) : (
                        <ul className="message-people">
                            {people.map((person) => (
                                <li key={person._id}>
                                    <span>
                                        <strong>{person.fullName}</strong>
                                        <small>{personLine(person)}</small>
                                    </span>
                                    <IconButton icon={X} size={16} label={`Remove ${person.fullName}`} onClick={() => onChange(people.filter((other) => other._id !== person._id))} />
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
        </div>
    );
}

export default function MessageComposePage() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const confirm = useConfirm();
    const formRef = useRef(null);
    const options = audienceOptionsFor(user.permissionRole);
    // Only coordinators pick whose students; an advisor's group is always their own students.
    const choosesAdvisor = user.permissionRole === "coordinator";
    // With one choice there is nothing to pick, so the form starts on it.
    const startForm = options.length === 1 ? { ...EMPTY_FORM, audience: options[0][0] } : EMPTY_FORM;
    const [form, setForm] = useState(startForm);
    const [showErrors, setShowErrors] = useState(false);
    const [saveError, setSaveError] = useState("");
    const [sending, setSending] = useState(false);
    const back = { to: "/messages/sent", label: "Back to sent" };

    const advisors = useLoad(
        async (signal) => (choosesAdvisor
            ? (await axiosClient.get("/advisors", { signal })).data.advisors.filter((advisor) => advisor.inAdvisingSystem && advisor.isActive)
            : []),
        { fallback: "We could not load the advisors." },
    );

    // How many people a whole group holds, shown before sending.
    const groupKey = form.audience && form.audience !== "selected" && (form.audience !== "advisor_students" || !choosesAdvisor || form.advisorId)
        ? `${form.audience}:${form.advisorId}`
        : "";
    const groupCount = useLoad(
        async (signal) => {
            if (!groupKey) return null;
            const params = { audience: form.audience, ...(form.audience === "advisor_students" && choosesAdvisor && { advisorId: form.advisorId }) };
            return (await axiosClient.get("/messages/audience", { params, signal })).data.count;
        },
        { key: groupKey, fallback: "We could not count the people in this group." },
    );
    const recipientCount = form.audience === "selected" ? form.people.length : groupKey ? groupCount.data : null;

    const hasChanges = JSON.stringify(form) !== JSON.stringify(startForm);
    useUnsavedChanges(hasChanges && !sending);

    const errors = validate(form, choosesAdvisor);
    if (recipientCount === 0 && groupKey) errors.audience = "Nobody is in this group yet.";
    const visible = showErrors ? errors : {};

    function setField(name, value) {
        setSaveError("");
        setForm((current) => ({ ...current, [name]: value }));
    }

    function focusFirstError() {
        requestAnimationFrame(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus());
    }

    async function submit(event) {
        event.preventDefault();
        setSaveError("");
        setShowErrors(true);
        if (Object.keys(errors).length > 0) {
            setSaveError("Fix the marked fields before sending.");
            focusFirstError();
            return;
        }

        const who = typeof recipientCount === "number" ? peopleCount(recipientCount) : "everyone in this group";
        const confirmed = await confirm({
            title: `Send this message to ${who}?`,
            message: "Each of them gets a notification and an email. A sent message can't be changed or taken back.",
            confirmLabel: "Send message",
        });
        if (!confirmed) return;

        setSending(true);
        try {
            const { data } = await axiosClient.post("/messages", buildPayload(form, choosesAdvisor));
            navigate(`/messages/sent/${data.sentMessage._id}`, { replace: true });
        } catch (error) {
            setSaveError(requestError(error, "We could not send this message."));
            setSending(false);
        }
    }

    const countHint = form.audience === "selected" || !groupKey
        ? undefined
        : groupCount.error || (groupCount.data == null ? "Counting..." : `Goes to ${peopleCount(groupCount.data)}.`);

    return (
        <div className="message-reading">
            <PageHeader title="New message" back={back} />
            <form className="message-editor" ref={formRef} noValidate onSubmit={submit}>
                <section className="card message-card" aria-labelledby="message-to-heading">
                    <h2 id="message-to-heading">To</h2>
                    {options.length > 1 && <div className="message-fields">
                        <FormField label="Who receives it" required description={countHint} error={visible.audience}>
                            <select value={form.audience} onChange={(event) => setField("audience", event.target.value)}>
                                <option value="">Choose who receives it</option>
                                {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                        </FormField>

                        {form.audience === "advisor_students" && choosesAdvisor && (
                            <FormField label="Advisor" required description={advisors.error} error={visible.advisorId}>
                                <select value={form.advisorId} disabled={!advisors.data} onChange={(event) => setField("advisorId", event.target.value)}>
                                    <option value="">{advisors.data ? "Choose an advisor" : "Loading advisors..."}</option>
                                    {(advisors.data ?? []).map((advisor) => (
                                        <option key={advisor._id} value={advisor._id}>
                                            {advisor.fullName} ({advisor.assignedStudentCount === 1 ? "1 student" : `${advisor.assignedStudentCount} students`})
                                        </option>
                                    ))}
                                </select>
                            </FormField>
                        )}
                    </div>}

                    {form.audience === "selected" && (
                        <PeoplePicker people={form.people} error={visible.people} hint={recipientHint(user.permissionRole)} onChange={(people) => setField("people", people)} />
                    )}
                </section>

                <section className="card message-card" aria-labelledby="message-content-heading">
                    <h2 id="message-content-heading">Message</h2>
                    <FormField label="Subject" required description="The title of the notification and the email." error={visible.subject}>
                        <input value={form.subject} maxLength={SUBJECT_MAX} onChange={(event) => setField("subject", event.target.value)} />
                    </FormField>
                    <FormField label="Message" required description={`${form.body.length} of ${BODY_MAX} characters.`} error={visible.body}>
                        <textarea rows={8} value={form.body} maxLength={BODY_MAX} onChange={(event) => setField("body", event.target.value)} />
                    </FormField>
                </section>

                <FormActions error={saveError} hint="Each person gets it in their notifications and by email.">
                    <Link className="btn btn-outline-primary" to={back.to}>Cancel</Link>
                    <Button variant="primary" type="submit" icon={Send} loading={sending}>Send message</Button>
                </FormActions>
            </form>
        </div>
    );
}
