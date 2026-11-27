import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import axiosClient from "../../api/axiosClient.js";
import FormActions from "../../components/patterns/FormActions.jsx";
import { Button, ErrorState, FormField, LoadingState, PageHeader, recordTitle } from "../../components/ui";
import useUnsavedChanges from "../../hooks/useUnsavedChanges.js";
import { SEASONS, formatTerm, requestError } from "./adminShared.js";
import "./Admin.css";

const DATE_SECTIONS = [
    ["Registration", [["registrationStartDate", "Opens"], ["registrationEndDate", "Closes"]]],
    ["Term", [["termStartDate", "Starts"], ["termEndDate", "Ends"]]],
    ["Teaching", [["teachingStartDate", "Starts"], ["teachingEndDate", "Ends"]]],
    ["Deadlines", [["advisingDeadline", "Advising"], ["swapDeadline", "Whole-schedule swap"]]],
];
const DATE_FIELDS = DATE_SECTIONS.flatMap(([, fields]) => fields.map(([field]) => field));

const EMPTY_FORM = { academicYear: "", season: "", ...Object.fromEntries(DATE_FIELDS.map((field) => [field, ""])) };

function formFromTerm(term) {
    return {
        academicYear: term.academicYear,
        season: term.season,
        ...Object.fromEntries(DATE_FIELDS.map((field) => [field, term[field] ? new Date(term[field]).toISOString().slice(0, 10) : ""])),
    };
}

function validate(form) {
    const errors = {};
    if (!/^\d{4}\/\d{4}$/.test(form.academicYear.trim())) errors.academicYear = "Use the format 2026/2027.";
    if (!form.season) errors.season = "Choose a season.";
    for (const field of DATE_FIELDS) {
        if (!form[field]) errors[field] = "Choose a date.";
    }
    return errors;
}

export default function TermEditorPage() {
    const { termId } = useParams();
    const isNew = !termId;
    const navigate = useNavigate();
    const formRef = useRef(null);
    const [term, setTerm] = useState(null);
    const [form, setForm] = useState(isNew ? EMPTY_FORM : null);
    const [savedForm, setSavedForm] = useState(isNew ? EMPTY_FORM : null);
    const [loadError, setLoadError] = useState(null);
    const [loadKey, setLoadKey] = useState(0);
    const [showErrors, setShowErrors] = useState(false);
    const [duplicate, setDuplicate] = useState("");
    const [saveError, setSaveError] = useState("");
    const [saving, setSaving] = useState(false);
    const back = { to: "/admin/terms", label: "Back to academic terms" };

    useEffect(() => {
        if (isNew) return undefined;
        const controller = new AbortController();
        setLoadError(null);
        // The API has no single-term read, so the term comes from the list.
        axiosClient.get("/terms", { signal: controller.signal }).then(({ data }) => {
            const found = data.terms.find((item) => item._id === termId);
            if (!found) {
                setLoadError({ message: "Academic term not found.", canRetry: false });
                return;
            }
            setTerm(found);
            const initial = formFromTerm(found);
            setForm(initial);
            setSavedForm(initial);
        }).catch((error) => {
            if (!controller.signal.aborted) setLoadError({ message: requestError(error, "We could not load this term."), canRetry: true });
        });
        return () => controller.abort();
    }, [isNew, loadKey, termId]);

    const hasChanges = form !== null && JSON.stringify(form) !== JSON.stringify(savedForm);
    useUnsavedChanges(hasChanges && !saving);

    if (!form) {
        return (
            <div>
                <PageHeader title={recordTitle("Edit academic term", loadError?.message)} back={back} />
                {loadError
                    ? <ErrorState message={loadError.message} onRetry={loadError.canRetry ? () => setLoadKey((key) => key + 1) : undefined} />
                    : <LoadingState label="Loading term..." />}
            </div>
        );
    }

    const errors = validate(form);
    const visible = showErrors ? errors : {};

    function setField(name, value) {
        setSaveError("");
        setDuplicate("");
        setForm((current) => ({ ...current, [name]: value }));
    }

    function focusFirstError() {
        requestAnimationFrame(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus());
    }

    async function submit(event) {
        event.preventDefault();
        setSaveError("");
        setDuplicate("");
        setShowErrors(true);
        if (Object.keys(errors).length > 0) {
            setSaveError("Fix the marked fields before saving.");
            focusFirstError();
            return;
        }
        setSaving(true);
        try {
            const payload = { ...form, academicYear: form.academicYear.trim() };
            const { data } = isNew ? await axiosClient.post("/terms", payload) : await axiosClient.put(`/terms/${termId}`, payload);
            navigate("/admin/terms", { state: { notice: `${formatTerm(data.term)} ${isNew ? "created" : "updated"}.` } });
        } catch (error) {
            if (error.response?.status === 409) {
                setDuplicate("This year and season already exist.");
                setSaveError("Choose a different year or season.");
                focusFirstError();
            } else {
                setSaveError(requestError(error, "We could not save this term."));
            }
            setSaving(false);
        }
    }

    return (
        <div className="admin-reading">
            <PageHeader title={isNew ? "New academic term" : `Edit ${formatTerm(term)}`} back={back} />
            <form className="admin-editor" ref={formRef} noValidate onSubmit={submit}>
                <section className="card admin-card" aria-labelledby="term-details-heading">
                    <h2 id="term-details-heading">Term</h2>
                    <div className="admin-fields">
                        <FormField label="Academic year" required description="For example 2026/2027." error={visible.academicYear || duplicate}>
                            <input value={form.academicYear} maxLength={9} onChange={(event) => setField("academicYear", event.target.value)} />
                        </FormField>
                        <FormField label="Season" required error={visible.season}>
                            <select value={form.season} onChange={(event) => setField("season", event.target.value)}>
                                <option value="">Choose a season</option>
                                {SEASONS.map((season) => <option key={season} value={season}>{season}</option>)}
                            </select>
                        </FormField>
                    </div>
                </section>

                <section className="card admin-card" aria-labelledby="term-dates-heading">
                    <h2 id="term-dates-heading">Dates</h2>
                    {DATE_SECTIONS.map(([section, fields]) => (
                        <div className="admin-fields" key={section}>
                            {fields.map(([field, label]) => (
                                <FormField key={field} label={section === "Deadlines" ? `${label} deadline` : `${section} ${label.toLowerCase()}`} required error={visible[field]}>
                                    <input type="date" value={form[field]} onChange={(event) => setField(field, event.target.value)} />
                                </FormField>
                            ))}
                        </div>
                    ))}
                </section>

                <FormActions error={saveError}>
                    <Link className="btn btn-outline-primary" to="/admin/terms">Cancel</Link>
                    <Button variant="primary" type="submit" loading={saving}>{isNew ? "Create term" : "Save changes"}</Button>
                </FormActions>
            </form>
        </div>
    );
}
