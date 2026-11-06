import { useState } from "react";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, Dialog, FormField } from "../../components/ui";
import { formatTerm, requestError } from "./adminShared.js";
import "./Admin.css";

function startsBefore(term, target) {
    return new Date(term.termStartDate) < new Date(target.termStartDate);
}

// Terms that can be copied from into targetId, latest first.
function sourceTermsFor(terms, targetId) {
    const target = terms.find((term) => term._id === targetId);
    if (!target) return [];
    return terms
        .filter((term) => startsBefore(term, target))
        .sort((a, b) => new Date(b.termStartDate) - new Date(a.termStartDate));
}

function CourseLabel({ item }) {
    return <strong>{item.courseCode}{item.title ? ` — ${item.title}` : ""}</strong>;
}

/**
 * Req 24: copy a previous term's published offerings into a later term as unpublished
 * drafts. The result stays in the dialog so the administrator can see what to review.
 */
export default function CopyOfferingsDialog({ terms, initialTargetId, onClose, onCopied, onViewCopies }) {
    const [targetId, setTargetId] = useState(initialTargetId ?? "");
    const [sourceId, setSourceId] = useState(sourceTermsFor(terms, initialTargetId)[0]?._id ?? "");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [result, setResult] = useState(null);

    const sourceTerms = sourceTermsFor(terms, targetId);
    const target = terms.find((term) => term._id === targetId);

    function chooseTarget(value) {
        setTargetId(value);
        setSourceId(sourceTermsFor(terms, value)[0]?._id ?? "");
        setError("");
    }

    function validate() {
        if (!targetId) return "Choose the term to copy into.";
        if (!sourceId) return "Choose the term to copy from.";
        return "";
    }

    async function submit(event) {
        event.preventDefault();
        const problem = validate();
        if (problem) {
            setError(problem);
            return;
        }
        setSaving(true);
        setError("");
        try {
            const { data } = await axiosClient.post("/offerings/copy", { sourceTermId: sourceId, targetTermId: targetId });
            setResult(data);
            if (data.copied.length > 0) onCopied();
        } catch (requestFailure) {
            setError(requestError(requestFailure, "We could not copy these offerings."));
        } finally {
            setSaving(false);
        }
    }

    if (result) {
        const flagged = result.copied.filter((item) => item.conflicts.length > 0 || item.removedInstructors.length > 0);
        const clean = result.copied.filter((item) => !flagged.includes(item));
        return (
            <Dialog
                open
                onClose={onClose}
                title={`Copied into ${formatTerm(target)}`}
                size="lg"
                footer={<>
                    <Button onClick={onClose}>Close</Button>
                    {result.copied.length > 0 && <Button variant="primary" onClick={() => onViewCopies(targetId)}>View copied offerings</Button>}
                </>}
            >
                <div className="admin-copy">
                    <Alert tone={result.copied.length > 0 ? "success" : "info"}>{result.message}</Alert>

                    {flagged.length > 0 && (
                        <section aria-labelledby="copy-flagged-heading">
                            <h3 id="copy-flagged-heading">Check before publishing ({flagged.length})</h3>
                            <ul className="admin-copy-list">
                                {flagged.map((item) => (
                                    <li key={item.offeringId}>
                                        <CourseLabel item={item} />
                                        {item.conflicts.map((conflict) => <small key={conflict}>{conflict}.</small>)}
                                        {item.removedInstructors.length > 0 && (
                                            <small>Left off because they are no longer active: {item.removedInstructors.join(", ")}.</small>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}

                    {clean.length > 0 && (
                        <section aria-labelledby="copy-clean-heading">
                            <h3 id="copy-clean-heading">Copied with no issues ({clean.length})</h3>
                            <p className="admin-copy-codes">{clean.map((item) => item.courseCode).join(", ")}</p>
                        </section>
                    )}

                    {result.skipped.length > 0 && (
                        <section aria-labelledby="copy-skipped-heading">
                            <h3 id="copy-skipped-heading">Not copied ({result.skipped.length})</h3>
                            <ul className="admin-copy-list">
                                {result.skipped.map((item) => (
                                    <li key={item.courseCode}>
                                        <CourseLabel item={item} />
                                        <small>{item.reason}</small>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                </div>
            </Dialog>
        );
    }

    return (
        <Dialog
            open
            onClose={onClose}
            title="Copy offerings from another term"
            busy={saving}
            footer={<>
                <Button onClick={onClose} disabled={saving}>Cancel</Button>
                {sourceTerms.length > 0 && <Button variant="primary" type="submit" form="copy-offerings-form" loading={saving}>Copy offerings</Button>}
            </>}
        >
            <form id="copy-offerings-form" className="admin-copy" noValidate onSubmit={submit}>
                <p className="admin-card-note">
                    Published offerings are copied with their instructors, eligible groups and sessions, as unpublished drafts.
                    Students, seat counts and requests are not copied, and courses the term already offers are skipped.
                </p>
                <FormField label="Copy into" required>
                    <select data-autofocus value={targetId} disabled={saving} onChange={(event) => chooseTarget(event.target.value)}>
                        <option value="">Choose a term</option>
                        {terms.map((term) => <option key={term._id} value={term._id}>{formatTerm(term)}</option>)}
                    </select>
                </FormField>
                {target && sourceTerms.length === 0 ? (
                    <Alert tone="warning">No term starts before {formatTerm(target)}, so there is nothing to copy into it. Choose a later term.</Alert>
                ) : (
                    <FormField label="Copy from" required description="Only terms that start before the term you copy into.">
                        <select value={sourceId} disabled={saving || !target} onChange={(event) => { setSourceId(event.target.value); setError(""); }}>
                            <option value="">Choose a term</option>
                            {sourceTerms.map((term) => <option key={term._id} value={term._id}>{formatTerm(term)}</option>)}
                        </select>
                    </FormField>
                )}
                {error && <Alert tone="error">{error}</Alert>}
            </form>
        </Dialog>
    );
}
