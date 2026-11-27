import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import "./MetricStrip.css";

/**
 * Key figures as one compact strip (2026-11-27, on user request; replaces underlined inline figures
 * and the separate stat tiles). Each cell: the number, then a short label, then an optional detail.
 * A cell with `to` is one link over its whole area and shows a small arrow; `#id` stays on the page.
 * `tone` (success, warning, danger) colours the number only when the status means something.
 * `value` undefined is still loading and null means no figure yet (both show a dash); `unavailable`
 * says the figure could not be loaded. `plain` drops the strip's own border inside a card that already
 * has one. Used on every role's dashboard.
 */
export default function MetricStrip({ label, items, plain = false, className = "" }) {
    return (
        <ul className={`metric-strip${plain ? " metric-strip-plain" : ""}${className ? ` ${className}` : ""}`} aria-label={label}>
            {items.map(({ key, value, label: name, detail, to, tone, unavailable }) => {
                const loading = value === undefined && !unavailable;
                const failed = Boolean(unavailable);
                const content = <>
                    <span className="metric-value-row">
                        <strong className={`metric-value${tone && !loading && !failed ? ` metric-${tone}` : ""}`}>{value === undefined || value === null || failed ? "–" : value}</strong>
                        {to && <ArrowUpRight className="metric-arrow" size={14} aria-hidden="true" />}
                    </span>
                    <span className="metric-label">{name}</span>
                    {(detail || failed) && <span className="metric-detail">{failed ? "Unavailable right now" : detail}</span>}
                </>;
                const id = key ?? name;
                return (
                    <li key={id} aria-busy={loading || undefined}>
                        {!to || failed ? <div className="metric">{content}</div>
                            : to.startsWith("#") ? <a className="metric metric-link" href={to}>{content}</a>
                                : <Link className="metric metric-link" to={to}>{content}</Link>}
                    </li>
                );
            })}
        </ul>
    );
}
