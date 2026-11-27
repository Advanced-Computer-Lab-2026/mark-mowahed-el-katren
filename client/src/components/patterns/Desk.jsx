import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronRight } from "lucide-react";
import { Button } from "../ui";
import "./Desk.css";

/*
 * Staff dashboards as one desk (2026-11-27, on user request). The earlier grid of equal panels
 * repeated the same counts in up to four places and gave no starting point. Now: one queue of work,
 * gaps only when they exist, and one quiet line of figures. Each part still loads and fails alone.
 */

const DAY = 24 * 60 * 60 * 1000;

/** "today", "1 day", "12 days": how long something has waited. */
export function waitingFor(since) {
    const time = new Date(since).getTime();
    if (!Number.isFinite(time)) return null;
    const days = Math.floor((Date.now() - time) / DAY);
    return days <= 0 ? "today" : `${days} ${days === 1 ? "day" : "days"}`;
}

/** The page body: one column, read top to bottom. */
export function Desk({ children }) {
    return <div className="desk">{children}</div>;
}

/** A titled region of the desk, without card chrome of its own. */
export function DeskSection({ id, title, description, action, children }) {
    const headingId = useId();
    return (
        <section className="desk-section" id={id} aria-labelledby={headingId}>
            <div className="desk-section-head">
                <div>
                    <h2 id={headingId}>{title}</h2>
                    {description && <p>{description}</p>}
                </div>
                {action && <div className="desk-section-action">{action}</div>}
            </div>
            {children}
        </section>
    );
}

/**
 * The role's work in one list, most urgent first. `groups` become filter buttons with their counts.
 * `items`: `{ key, group, title, meta, waiting, actionLabel, to, content }`; `content` replaces the
 * link for a row that is decided in place. Shows `limit` rows, then "Show all". `groupInMeta: false`
 * leaves the group name out of each row when the row's own text already says what it is.
 */
export function TaskQueue({ label, groups, items, limit = 6, empty, footer, notice, groupInMeta = true }) {
    const [filter, setFilter] = useState("all");
    const [open, setOpen] = useState(false);
    const counts = Object.fromEntries(groups.map((group) => [group.key, items.filter((item) => item.group === group.key).length]));
    const active = filter === "all" || counts[filter] ? filter : "all";
    const shown = active === "all" ? items : items.filter((item) => item.group === active);
    const visible = open ? shown : shown.slice(0, limit);
    const usedGroups = groups.filter((group) => counts[group.key] > 0);
    const groupLabel = (key) => groups.find((group) => group.key === key)?.label;

    function choose(key) {
        setFilter(key);
        setOpen(false);
    }

    return (
        <div className="card task-queue">
            {usedGroups.length > 1 && (
                <div className="task-filter" role="group" aria-label={`Show ${label}`}>
                    {/* The shared tiers: the chosen filter is the section's main button, the others its second tier. */}
                    <button type="button" className="btn btn-sm" aria-pressed={active === "all"} onClick={() => choose("all")}>All <span className="num">{items.length}</span></button>
                    {usedGroups.map((group) => (
                        <button type="button" className="btn btn-sm" key={group.key} aria-pressed={active === group.key} onClick={() => choose(group.key)}>
                            {group.label} <span className="num">{counts[group.key]}</span>
                        </button>
                    ))}
                </div>
            )}
            {notice}
            {items.length === 0 ? empty : (
                <ul className="task-list" aria-label={label}>
                    {visible.map((item) => (
                        <li key={item.key} className="task-row">
                            {item.content ?? (
                                <Link className="task-link" to={item.to}>
                                    <span className="task-copy">
                                        <strong>{item.title}</strong>
                                        <small>{[groupInMeta && groupLabel(item.group), item.meta].filter(Boolean).join(" · ")}</small>
                                    </span>
                                    {item.waiting && <span className="task-waiting">Waiting {item.waiting}</span>}
                                    <span className="task-action">{item.actionLabel ?? "Open"}<ChevronRight size={16} aria-hidden="true" /></span>
                                </Link>
                            )}
                        </li>
                    ))}
                </ul>
            )}
            {(shown.length > limit || footer) && (
                <div className="task-footer">
                    {shown.length > limit && (
                        <Button className="btn-sm" aria-expanded={open} onClick={() => setOpen((current) => !current)}>
                            {open ? "Show fewer" : `Show all ${shown.length}`}
                        </Button>
                    )}
                    {footer}
                </div>
            )}
        </div>
    );
}

/**
 * What is missing, as sentences with the fix beside them. Items counting 0 are left out; when
 * nothing is missing, `clear` is one quiet line. A `count` of null means it could not be loaded.
 */
export function GapList({ items, clear }) {
    const gaps = items.filter((item) => item.count === null || item.count > 0);
    if (gaps.length === 0) return <p className="gap-clear"><Check size={16} aria-hidden="true" /> {clear}</p>;
    return (
        <ul className="gap-list">
            {gaps.map((item) => (
                <li key={item.key}>
                    <span>{item.count === null ? item.unknown : item.text(item.count)}</span>
                    {item.to && item.count !== null && <Link to={item.to}>{item.actionLabel}</Link>}
                </li>
            ))}
        </ul>
    );
}
