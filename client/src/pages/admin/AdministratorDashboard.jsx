import { Link } from "react-router-dom";
import { ArrowRight, ChevronRight, CircleAlert, CircleCheck } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { Desk, DeskSection } from "../../components/patterns/Desk.jsx";
import MetricStrip from "../../components/patterns/MetricStrip.jsx";
import { Alert, Button, EmptyState, LoadingState, PageHeader } from "../../components/ui";
import useLoad from "../../hooks/useLoad.js";
import { termSummary, useCurrentTerms } from "../dashboards/dashboardShared.jsx";
import { defaultTerm, formatDate, formatTerm } from "./adminShared.js";
import "./AdministratorDashboard.css";

const FINANCIAL_STATUSES = [["paid", "Paid"], ["deferred", "Deferred to next installment"], ["refunded", "Refunded"], ["cancelled", "Cancelled"]];
// Colour only where the status means something: money received, or still owed.
const PAYMENT_TONES = { paid: "success", deferred: "warning" };
const KEY_DATES = [
    ["Registration opens", "registrationStartDate"],
    ["Registration closes", "registrationEndDate"],
    ["Advising closes", "advisingDeadline"],
    ["Swaps close", "swapDeadline"],
    ["Teaching starts", "teachingStartDate"],
    ["Teaching ends", "teachingEndDate"],
];

// Setup is about the term being prepared: the one open for advising, as in the page header
// (2026-11-27: the checklist used the running term, so the header and the checklist named different
// terms). With no term open for advising it falls back to the running or next term. The offerings
// links carry this term's ID, so their counts match.
async function loadSetup(signal) {
    const [{ data: termData }, { data: courseData }, { data: current }] = await Promise.all([
        axiosClient.get("/terms", { signal }),
        axiosClient.get("/courses", { signal }),
        axiosClient.get("/terms/current", { signal }),
    ]);
    const preparing = current.advisingTerm && termData.terms.find((item) => String(item._id) === String(current.advisingTerm._id));
    const term = preparing ?? defaultTerm(termData.terms);
    const offerings = term ? (await axiosClient.get("/offerings", { params: { academicTermId: term._id }, signal })).data.offerings : [];
    return { term, offerings, activeCourses: courseData.courses.filter((course) => course.isActive).length };
}

function setupSteps({ term, offerings, activeCourses }) {
    const offeringsPath = term ? `/admin/offerings?academicTermId=${term._id}` : "/admin/offerings";
    const unpublished = offerings.filter((offering) => !offering.isPublished).length;
    const advisingOpen = term && new Date(term.advisingDeadline).getTime() > Date.now();
    return [
        { label: "Courses in the catalogue", done: activeCourses > 0, detail: `${activeCourses} active`, to: "/admin/courses?status=active" },
        { label: "Academic term created", done: Boolean(term), detail: term ? formatTerm(term) : "No terms yet", to: "/admin/terms" },
        { label: "Term open for advising", done: Boolean(advisingOpen), detail: term ? `${advisingOpen ? "Closes" : "Closed"} ${formatDate(term.advisingDeadline)}` : "Needs a term", to: "/admin/terms" },
        { label: "Course offerings added", done: offerings.length > 0, detail: `${offerings.length} this term`, to: offeringsPath },
        { label: "Every offering is published", done: offerings.length > 0 && unpublished === 0, detail: unpublished ? `${unpublished} not published` : offerings.length ? "All published" : "No offerings yet", to: unpublished ? `${offeringsPath}&status=draft` : offeringsPath },
    ];
}

async function loadFinancials(signal) {
    return Promise.all(FINANCIAL_STATUSES.map(async ([status, text]) => {
        const { data } = await axiosClient.get("/extra-hours/financial-records", { params: { status, limit: 1 }, signal });
        return { key: status, text, count: data.pagination.total, to: `/staff/extra-hours-financials?status=${status}` };
    }));
}

function ErrorLine({ state }) {
    return <Alert tone="error" action={<Button className="btn-sm" onClick={state.reload}>Try again</Button>}>{state.error}</Alert>;
}

export default function AdministratorDashboard() {
    const terms = useCurrentTerms();
    const setup = useLoad(loadSetup, { fallback: "We could not load the term setup." });
    const students = useLoad(async (signal) => (await axiosClient.get("/students", { params: { accountStatus: "active" }, signal })).data.students.length, { fallback: "We could not load the student count." });
    const financials = useLoad(loadFinancials, { fallback: "We could not load the financial records." });
    const pending = useLoad(async (signal) => (await axiosClient.get("/extra-hours/requests", { params: { status: "pending", limit: 1 }, signal })).data.pagination.total, { fallback: "We could not load the pending requests." });

    // What is left to do comes first.
    const steps = setup.data && setupSteps(setup.data).sort((a, b) => a.done - b.done);
    const remaining = steps?.filter((step) => !step.done).length;
    const term = setup.data?.term;
    const dates = term ? KEY_DATES.map(([label, field]) => ({ label, field, value: term[field] })).sort((a, b) => new Date(a.value) - new Date(b.value)) : [];
    const nextDate = dates.find((date) => new Date(date.value).getTime() >= Date.now());
    const unpublished = setup.data?.offerings.filter((offering) => !offering.isPublished).length;

    return (
        <div className="desk-page">
            <PageHeader title="Overview" description={termSummary(terms)} />
            <Desk>
                <DeskSection
                    title="Term setup"
                    description={steps ? (remaining ? `${remaining} of ${steps.length} steps still need you.` : "Every setup step is done for this term.") : undefined}
                >
                    {!setup.data ? (setup.error ? <ErrorLine state={setup} /> : <LoadingState label="Loading the term setup..." />) : (
                        <ul className="card admin-setup">
                            {steps.map(({ label, done, detail, to }) => (
                                <li key={label}>
                                    <Link className="admin-setup-row" to={to}>
                                        {done ? <CircleCheck className="admin-setup-done" size={18} aria-hidden="true" /> : <CircleAlert className="admin-setup-todo" size={18} aria-hidden="true" />}
                                        <span className="admin-setup-label">{label}<span className="sr-only">{done ? " (done)" : " (to do)"}</span></span>
                                        <span className={done ? "admin-setup-detail" : "admin-setup-detail admin-setup-todo"}>{detail}</span>
                                        <ChevronRight className="admin-setup-arrow" size={16} aria-hidden="true" />
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}
                </DeskSection>

                <DeskSection title={term ? `Dates for ${formatTerm(term)}` : "Term dates"} action={<Link className="btn btn-sm" to="/admin/terms">Manage terms <ArrowRight size={14} aria-hidden="true" /></Link>}>
                    {!setup.data ? (setup.error ? null : <LoadingState label="Loading dates..." />) : !term ? <EmptyState title="No academic term yet" /> : (
                        <dl className="card admin-date-grid">
                            {dates.map(({ label, field, value }) => (
                                <div key={field} className={nextDate?.field === field ? "is-next" : undefined}>
                                    <dt>{label}{nextDate?.field === field && <span className="badge badge-accent">Next</span>}</dt>
                                    <dd>{formatDate(value)}</dd>
                                </div>
                            ))}
                        </dl>
                    )}
                </DeskSection>

                <DeskSection title="Academic overview">
                    <MetricStrip label="Academic overview" items={[
                        { key: "students", label: "Active students", value: students.data, unavailable: Boolean(students.error), to: "/staff/students?accountStatus=active" },
                        { key: "courses", label: "Active courses", value: setup.data?.activeCourses, unavailable: Boolean(setup.error), to: "/admin/courses?status=active" },
                        { key: "unpublished", label: "Unpublished offerings", detail: term ? formatTerm(term) : undefined, value: unpublished, unavailable: Boolean(setup.error), tone: unpublished > 0 ? "warning" : undefined, to: term ? `/admin/offerings?academicTermId=${term._id}&status=draft` : "/admin/offerings" },
                        { key: "pending", label: "Extra hours awaiting a coordinator", value: pending.data, unavailable: Boolean(pending.error) },
                    ]} />
                </DeskSection>

                <DeskSection title="Extra-hours payments" action={<Link className="btn btn-sm" to="/staff/extra-hours-financials">All records <ArrowRight size={14} aria-hidden="true" /></Link>}>
                    {financials.error && !financials.data ? <ErrorLine state={financials} /> : (
                        <MetricStrip label="Extra-hours financial records by status" items={FINANCIAL_STATUSES.map(([key, text]) => {
                            const row = financials.data?.find((item) => item.key === key);
                            return { key, label: text, value: row?.count, to: `/staff/extra-hours-financials?status=${key}`, tone: row?.count > 0 ? PAYMENT_TONES[key] : undefined };
                        })} />
                    )}
                </DeskSection>
            </Desk>
        </div>
    );
}
