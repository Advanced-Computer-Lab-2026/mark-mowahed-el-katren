import { Link } from "react-router-dom";
import { CircleAlert, CircleCheck } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { BarList, DashboardColumns, Panel, PanelContent, SHOWN, ShowAll, StatStrip } from "../../components/patterns/Dashboard.jsx";
import { Alert, Button, EmptyState, PageHeader } from "../../components/ui";
import useLoad from "../../hooks/useLoad.js";
import { ScheduleActivityPanel, termSummary, useCurrentTerms } from "../dashboards/dashboardShared.jsx";
import ExtraHoursDashboard from "../extraHours/ExtraHoursDashboard.jsx";
import { defaultTerm, formatDate, formatTerm } from "./adminShared.js";
import "./AdministratorDashboard.css";

const FINANCIAL_STATUSES = [["paid", "Paid"], ["deferred", "Deferred to next installment"], ["refunded", "Refunded"], ["cancelled", "Cancelled"]];
const KEY_DATES = [
    ["Registration opens", "registrationStartDate"],
    ["Registration closes", "registrationEndDate"],
    ["Advising closes", "advisingDeadline"],
    ["Swaps close", "swapDeadline"],
    ["Teaching starts", "teachingStartDate"],
    ["Teaching ends", "teachingEndDate"],
];

/** The dates in order, and the few to show first: from the next one to come. */
function datesOf(term) {
    const dates = KEY_DATES.map(([label, field]) => ({ label, field, value: term[field] })).sort((a, b) => new Date(a.value) - new Date(b.value));
    const next = dates.findIndex((date) => new Date(date.value).getTime() >= Date.now());
    const start = Math.min(next === -1 ? dates.length : next, dates.length - SHOWN);
    return { dates, upcoming: dates.slice(start, start + SHOWN) };
}

// The offerings list opens on the same default term, so its filtered links match these counts.
async function loadSetup(signal) {
    const [{ data: termData }, { data: courseData }] = await Promise.all([
        axiosClient.get("/terms", { signal }),
        axiosClient.get("/courses", { signal }),
    ]);
    const term = defaultTerm(termData.terms);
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
    const counts = await Promise.all(FINANCIAL_STATUSES.map(async ([status, label]) => {
        const { data } = await axiosClient.get("/extra-hours/financial-records", { params: { status, limit: 1 }, signal });
        return { key: status, label, count: data.pagination.total, to: `/staff/extra-hours-financials?status=${status}` };
    }));
    return counts;
}

export default function AdministratorDashboard() {
    const terms = useCurrentTerms();
    const setup = useLoad(loadSetup, { fallback: "We could not load the term setup." });
    const students = useLoad(async (signal) => (await axiosClient.get("/students", { params: { accountStatus: "active" }, signal })).data.students.length, { fallback: "We could not load the student count." });
    const financials = useLoad(loadFinancials, { fallback: "We could not load the financial records." });
    const pending = useLoad(async (signal) => (await axiosClient.get("/extra-hours/requests", { params: { status: "pending", limit: 1 }, signal })).data.pagination, { fallback: "We could not load the pending requests." });

    // What is left to do comes first, so the short list never hides it.
    const steps = setup.data && setupSteps(setup.data).sort((a, b) => a.done - b.done);
    const { dates, upcoming } = setup.data?.term ? datesOf(setup.data.term) : { dates: [], upcoming: [] };
    const unpublished = setup.data?.offerings.filter((offering) => !offering.isPublished).length;
    const termId = setup.data?.term?._id;
    const statError = students.error || pending.error;

    return (
        <div>
            <PageHeader title="Dashboard" description={termSummary(terms)} />

            {statError && <Alert tone="error" action={<Button className="btn-sm" onClick={() => { students.reload(); pending.reload(); }}>Try again</Button>}>{statError}</Alert>}
            <StatStrip label="The system at a glance" items={[
                { label: "Active students", value: students.data, to: "/staff/students?accountStatus=active" },
                { label: "Active courses", value: setup.data?.activeCourses, to: "/admin/courses?status=active" },
                { label: "Unpublished offerings", value: unpublished, attention: unpublished > 0, to: termId ? `/admin/offerings?academicTermId=${termId}&status=draft` : "/admin/offerings" },
                { label: "Extra hours awaiting a coordinator", value: pending.data?.total, to: "#extra-hours" },
            ]} />

            <DashboardColumns
                main={<>
                    <ShowAll items={steps ?? []} label="setup steps">{(visible, button) => <Panel title="Term setup" count={steps ? `${steps.filter((step) => step.done).length} of ${steps.length} done` : null} action={button}>
                        <PanelContent state={setup} loadingLabel="Loading the term setup...">
                            {() => (
                                <ul className="admin-setup">
                                    {visible.map(({ label, done, detail, to }) => (
                                        <li key={label}>
                                            <Link className="admin-setup-row" to={to}>
                                                {done ? <CircleCheck className="admin-setup-done" size={18} aria-hidden="true" /> : <CircleAlert className="admin-setup-todo" size={18} aria-hidden="true" />}
                                                <span className="admin-setup-label">{label}<span className="sr-only">{done ? " (done)" : " (to do)"}</span></span>
                                                <span className={done ? "admin-setup-detail" : "admin-setup-detail admin-setup-todo"}>{detail}</span>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </PanelContent>
                    </Panel>}</ShowAll>
                    <ExtraHoursDashboard id="extra-hours" />
                </>}
                side={<>
                    <ShowAll items={dates} label="key dates">{(_visible, button, open) => <Panel title="Key dates" action={button} footer={<Link to="/admin/terms">Academic terms</Link>}>
                        <PanelContent state={setup} loadingLabel="Loading dates...">
                            {({ term }) => !term ? <EmptyState title="No academic term yet" /> : <>
                                <p className="dashboard-panel-description">{formatTerm(term)}</p>
                                <dl className="admin-dates">
                                    {(open ? dates : upcoming).map(({ label, field, value }) => <div key={field}><dt>{label}</dt><dd>{formatDate(value)}</dd></div>)}
                                </dl>
                            </>}
                        </PanelContent>
                    </Panel>}</ShowAll>
                    <ShowAll items={financials.data ?? []} label="statuses">{(visible, button) => <Panel title="Extra-hours records by status" action={button} footer={<Link to="/staff/extra-hours-financials">All financial records</Link>}>
                        <PanelContent state={financials} loadingLabel="Loading financial records...">
                            {(items) => <BarList items={visible} total={items.reduce((sum, item) => sum + item.count, 0)} />}
                        </PanelContent>
                    </Panel>}</ShowAll>
                    <ScheduleActivityPanel />
                </>}
            />
        </div>
    );
}
