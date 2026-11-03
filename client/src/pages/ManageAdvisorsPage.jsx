import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Mail, RotateCcw, UserMinus, UserPlus, Users } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import { useConfirm } from "../components/ui";
import SectionTabs from "../components/patterns/SectionTabs.jsx";
import "./AdminPages.css";
import "./AdvisorPages.css";

const ADVISOR_TABS = [
    { to: "/coordinator/advisors", label: "Manage advisors" },
    { to: "/coordinator/advisor-assignments", label: "Assign to students" },
];

// Same rule as the server: an exact @guc.edu.eg staff address.
const STAFF_EMAIL_PATTERN = /^[^\s@]+@guc\.edu\.eg$/i;
const LOOKUP_DELAY_MS = 400;

function requestError(error, fallback) {
    if (!error.response) return "We could not reach the server. Please try again.";
    return error.response.data?.message || fallback;
}

function initials(name) {
    return name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();
}

/**
 * Reqs 11-13: the coordinator types an advisor's GUC email. Once the email is
 * valid, the advisor's full name is looked up and shown together with the
 * action that applies: add them to the advising system or remove them from it.
 * The server emails the advisor after either change.
 */
export default function ManageAdvisorsPage() {
    const confirm = useConfirm();
    const [email, setEmail] = useState("");
    // lookup.status: idle | loading | found | error
    const [lookup, setLookup] = useState({ status: "idle", advisor: null, message: "" });
    const [saving, setSaving] = useState(false);
    const [result, setResult] = useState(null);
    const [advisors, setAdvisors] = useState([]);
    const [listLoading, setListLoading] = useState(true);
    const [listError, setListError] = useState("");

    const trimmedEmail = email.trim();
    const isValidEmail = STAFF_EMAIL_PATTERN.test(trimmedEmail);

    const loadAdvisors = useCallback(async () => {
        setListLoading(true);
        setListError("");
        try {
            const { data } = await axiosClient.get("/advisors");
            setAdvisors(data.advisors || []);
        } catch (error) {
            setListError(requestError(error, "We could not load the advisors."));
        } finally {
            setListLoading(false);
        }
    }, []);

    useEffect(() => {
        loadAdvisors();
    }, [loadAdvisors]);

    useEffect(() => {
        if (!isValidEmail) {
            setLookup({ status: "idle", advisor: null, message: "" });
            return undefined;
        }

        let cancelled = false;
        setLookup({ status: "loading", advisor: null, message: "" });

        // Wait until the user stops typing so each keystroke doesn't hit the API.
        const timer = setTimeout(async () => {
            try {
                const { data } = await axiosClient.get("/advisors/lookup", { params: { email: trimmedEmail } });
                if (!cancelled) setLookup({ status: "found", advisor: data.advisor, message: "" });
            } catch (error) {
                if (!cancelled) {
                    setLookup({ status: "error", advisor: null, message: requestError(error, "We could not look up this email.") });
                }
            }
        }, LOOKUP_DELAY_MS);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [trimmedEmail, isValidEmail]);

    function selectEmail(value) {
        setEmail(value);
        setResult(null);
    }

    async function runAction(path, fallbackMessage) {
        setSaving(true);
        setResult(null);
        try {
            const { data } = await axiosClient.post(path, { email: trimmedEmail });
            setLookup({ status: "found", advisor: data.advisor, message: "" });
            setResult({
                type: data.emailSent === false ? "warning" : "success",
                message: data.message,
                previewUrl: data.emailPreviewUrl || null,
            });
            loadAdvisors();
        } catch (error) {
            setResult({ type: "error", message: requestError(error, fallbackMessage) });
        } finally {
            setSaving(false);
        }
    }

    function handleAdd() {
        runAction("/advisors", "We could not add this advisor.");
    }

    async function handleRemove() {
        const confirmed = await confirm({
            title: `Remove ${advisor.fullName}?`,
            message: "They leave the advising system. Their past actions stay in the history.",
            confirmLabel: "Remove advisor",
            danger: true,
        });
        if (confirmed) runAction("/advisors/remove", "We could not remove this advisor.");
    }

    const advisor = lookup.status === "found" ? lookup.advisor : null;
    const hasStudents = advisor?.assignedStudentCount > 0;
    const showFormatHint = trimmedEmail.includes("@") && !isValidEmail;
    const inSystemCount = advisors.filter((item) => item.inAdvisingSystem).length;

    return (
        <div className="admin-page">
            <SectionTabs label="Advisors" items={ADVISOR_TABS} />
            <div className="page-title-row">
                <div>
                    <span className="eyebrow">Advising system</span>
                    <h1>Manage advisors</h1>
                    <p>Add an advisor to the advising system, or remove one, using their GUC email.</p>
                </div>
                <button className="btn btn-outline-primary" type="button" onClick={loadAdvisors} disabled={listLoading}>
                    <RotateCcw size={16} /> Refresh
                </button>
            </div>

            <div className="admin-columns advisor-columns">
                <section className="card admin-panel">
                    <div className="admin-panel-heading">
                        <div>
                            <h2>Find an advisor</h2>
                            <p>Their full name appears as soon as the email is recognised.</p>
                        </div>
                    </div>

                    <form className="admin-form" onSubmit={(event) => event.preventDefault()}>
                        <div className="form-field">
                            <label htmlFor="advisor-email">Advisor GUC email</label>
                            <input
                                id="advisor-email"
                                type="email"
                                value={email}
                                onChange={(event) => selectEmail(event.target.value)}
                                placeholder="name@guc.edu.eg"
                                autoComplete="off"
                                autoFocus
                            />
                            {showFormatHint && <span className="field-hint field-hint-error">Advisor emails must end in @guc.edu.eg.</span>}
                            {lookup.status === "loading" && <span className="field-hint">Looking up advisor…</span>}
                        </div>

                        {lookup.status === "error" && <div className="alert alert-error" role="alert">{lookup.message}</div>}

                        {advisor && (
                            <div className="person-card">
                                <span className="person-avatar" aria-hidden="true">{initials(advisor.fullName)}</span>
                                <div className="person-copy">
                                    <strong>{advisor.fullName}</strong>
                                    <span>{advisor.email}</span>
                                    <div className="person-badges">
                                        {advisor.inAdvisingSystem
                                            ? <span className="badge badge-success">In the advising system</span>
                                            : <span className="badge">Not in the advising system</span>}
                                        {!advisor.isActive && <span className="badge badge-danger-soft">Account deactivated</span>}
                                        {advisor.inAdvisingSystem && (
                                            <span className="badge badge-accent">
                                                {advisor.assignedStudentCount} assigned {advisor.assignedStudentCount === 1 ? "student" : "students"}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}

                        {result && (
                            <div className={`alert alert-${result.type}`} role={result.type === "error" ? "alert" : "status"}>
                                <div>{result.message}</div>
                                {result.previewUrl && (
                                    <div style={{ marginTop: "10px", display: "flex", alignItems: "center", gap: "8px" }}>
                                        <a
                                            href={result.previewUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="btn btn-sm btn-outline-primary"
                                            style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "6px" }}
                                        >
                                            <ExternalLink size={14} /> View Email ↗
                                        </a>
                                        <span className="muted" style={{ fontSize: "12px" }}>Captured in test inbox</span>
                                    </div>
                                )}
                            </div>
                        )}

                        {advisor && !advisor.inAdvisingSystem && (
                            <div className="admin-form-actions">
                                <button className="btn btn-primary" type="button" onClick={handleAdd} disabled={saving || !advisor.isActive}>
                                    <UserPlus size={16} /> {saving ? "Adding…" : "Add to advising system"}
                                </button>
                            </div>
                        )}

                        {advisor && advisor.inAdvisingSystem && (
                            <>
                                {hasStudents && (
                                    <span className="field-hint">
                                        {advisor.fullName} still has {advisor.assignedStudentCount} assigned
                                        {advisor.assignedStudentCount === 1 ? " student" : " students"}. Reassign them under
                                        Assign to students before removing {advisor.fullName}.
                                    </span>
                                )}
                                <div className="admin-form-actions">
                                    <button
                                        className="btn btn-outline-primary admin-danger-button"
                                        type="button"
                                        onClick={handleRemove}
                                        disabled={saving || hasStudents}
                                    >
                                        <UserMinus size={16} /> {saving ? "Removing…" : "Remove from advising system"}
                                    </button>
                                </div>
                            </>
                        )}
                    </form>
                </section>

                <section className="card admin-panel">
                    <div className="admin-panel-heading">
                        <div>
                            <h2>All advisors</h2>
                            <p>{inSystemCount} of {advisors.length} in the advising system · select one to fill in their email</p>
                        </div>
                    </div>

                    {listError && <div className="alert alert-error" role="alert">{listError}</div>}

                    {listLoading ? (
                        <div className="state" role="status">Loading advisors…</div>
                    ) : advisors.length === 0 ? (
                        <div className="admin-empty">
                            <Users size={24} />
                            <strong>No advisor accounts</strong>
                            <span>Advisor accounts are created by the system before they can be added.</span>
                        </div>
                    ) : (
                        <div className="admin-table-wrap">
                            <table className="table admin-table">
                                <thead>
                                    <tr>
                                        <th>Advisor</th>
                                        <th>Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {advisors.map((item) => (
                                        <tr key={item._id} className={item.email === trimmedEmail.toLowerCase() ? "selected-row" : ""}>
                                            <td>
                                                <button className="row-select-button" type="button" onClick={() => selectEmail(item.email)}>
                                                    <strong>{item.fullName}</strong>
                                                    <span><Mail size={11} /> {item.email}</span>
                                                </button>
                                            </td>
                                            <td>
                                                {item.inAdvisingSystem
                                                    ? <span className="badge badge-success">In system</span>
                                                    : <span className="badge">Not in system</span>}
                                                {!item.isActive && <> <span className="badge badge-danger-soft">Deactivated</span></>}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}
