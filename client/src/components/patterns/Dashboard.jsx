import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronRight } from "lucide-react";
import { Alert, Button, ErrorState, LoadingState } from "../ui";
import "./Dashboard.css";

/** How many rows a dashboard list shows before "View all". */
export const SHOWN = 3;

/** The key numbers at the top. A number with a link opens exactly the records it counts. */
export function StatStrip({ label, items }) {
    return (
        <ul className="stat-strip" aria-label={label}>
            {items.map(({ label: name, value, detail, to, attention }) => {
                const content = <>
                    <span className="stat-label">{name}</span>
                    <strong className={attention ? "stat-value stat-attention" : "stat-value"}>{value ?? "–"}</strong>
                    {detail && <span className="stat-detail">{detail}</span>}
                </>;
                // A "#section" link stays on this page, so the browser does the scrolling.
                return (
                    <li key={name}>
                        {!to ? <div className="stat">{content}</div>
                            : to.startsWith("#") ? <a className="stat" href={to}>{content}</a>
                                : <Link className="stat" to={to}>{content}</Link>}
                    </li>
                );
            })}
        </ul>
    );
}

/** Work on the left, context on the right. One column when the window is narrow. */
export function DashboardColumns({ main, side }) {
    return (
        <div className="dashboard-columns">
            <div className="dashboard-column">{main}</div>
            <div className="dashboard-column">{side}</div>
        </div>
    );
}

/** One titled card. `count` sits beside the title, `action` (View all) at the top right; `footer` holds links to related pages. */
export function Panel({ id, title, count, description, action, footer, headingRef, children }) {
    const headingId = useId();
    return (
        <section className="card dashboard-panel" id={id} aria-labelledby={headingId}>
            <div className="dashboard-panel-head">
                <h2 id={headingId} ref={headingRef} tabIndex={headingRef ? -1 : undefined}>{title}</h2>
                {count !== undefined && count !== null && <span className="badge">{count}</span>}
                {action && <div className="dashboard-panel-action">{action}</div>}
            </div>
            {description && <p className="dashboard-panel-description">{description}</p>}
            {children}
            {footer && <div className="dashboard-panel-footer">{footer}</div>}
        </section>
    );
}

/** The small button at the top right of a list that shows more than SHOWN rows. */
export function ViewAllButton({ count, label, open, onToggle }) {
    return (
        <Button variant="tertiary" className="btn-sm" aria-expanded={open} aria-label={open ? `Show less: ${label}` : `View all ${count} ${label}`} onClick={onToggle}>
            {open ? "Show less" : `View all ${count}`}
        </Button>
    );
}

/** The same control when a page already lists exactly these records. */
export function ViewAllLink({ count, label, to }) {
    if (count <= SHOWN) return null;
    return <Link className="btn btn-tertiary btn-sm" to={to} aria-label={`View all ${count} ${label}`}>View all {count}</Link>;
}

/**
 * Every dashboard list shows SHOWN rows and opens in place. `children(visible, button, open)`
 * puts the rows and the button; there is no button when nothing is hidden.
 */
export function ShowAll({ items, label, children }) {
    const [open, setOpen] = useState(false);
    const button = items.length > SHOWN ? <ViewAllButton count={items.length} label={label} open={open} onToggle={() => setOpen((current) => !current)} /> : null;
    return children(open ? items : items.slice(0, SHOWN), button, open);
}

/** Shows a useLoad() result: loading, failed with retry, or the content. */
export function PanelContent({ state, loadingLabel, children }) {
    if (!state.data) return state.error ? <ErrorState message={state.error} onRetry={state.reload} /> : <LoadingState label={loadingLabel} />;
    return <>
        {state.error && <Alert tone="error" action={<Button className="btn-sm" onClick={state.reload}>Try again</Button>}>{state.error} This may be out of date.</Alert>}
        {children(state.data)}
    </>;
}

/** Rows that each open one record. */
export function WorkList({ items }) {
    return (
        <ul className="work-list">
            {items.map(({ key, title, meta, badge, to }) => (
                <li key={key}>
                    <Link className="work-row" to={to}>
                        <span className="work-row-copy">
                            <strong>{title}</strong>
                            {meta && <small>{meta}</small>}
                        </span>
                        {badge}
                        <ChevronRight size={16} aria-hidden="true" />
                    </Link>
                </li>
            ))}
        </ul>
    );
}

/** How a whole splits into parts. Every value is printed, so the bars only help compare. `total` is the whole when `items` are only some of its parts. */
export function BarList({ items, total = items.reduce((sum, item) => sum + item.count, 0) }) {
    return (
        <ul className="bar-list">
            {items.map(({ key, label, count, to }) => {
                const content = <>
                    <span className="bar-label">{label}</span>
                    <strong className="bar-count">{count}</strong>
                    <svg className="bar-track" width="100%" height="6" aria-hidden="true">
                        <rect className="bar-fill" width={`${total ? (count / total) * 100 : 0}%`} height="6" rx="3" />
                    </svg>
                </>;
                return <li key={key ?? label}>{to ? <Link className="bar-row" to={to}>{content}</Link> : <div className="bar-row">{content}</div>}</li>;
            })}
        </ul>
    );
}

/** Where a record is in a fixed sequence. `current` is the step in progress; steps.length means all done. */
export function StepTracker({ label, steps, current }) {
    return (
        <ol className="step-tracker" aria-label={label}>
            {steps.map((step, index) => {
                const state = index < current ? "done" : index === current ? "current" : "upcoming";
                return (
                    <li className={`step step-${state}`} key={step} aria-current={state === "current" ? "step" : undefined}>
                        <span className="step-mark" aria-hidden="true">{state === "done" ? <Check size={14} /> : index + 1}</span>
                        <span>{step}<span className="sr-only">{state === "done" ? " (done)" : state === "current" ? " (in progress)" : " (not started)"}</span></span>
                    </li>
                );
            })}
        </ol>
    );
}
