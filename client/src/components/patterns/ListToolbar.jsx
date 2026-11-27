import { Children, Fragment, isValidElement, useId, useState } from "react";
import { ChevronDown, Search, X } from "lucide-react";
import { Button, IconButton } from "../ui";
import "./ListToolbar.css";

export function FilterSelect({ label, value, onChange, children }) {
    const id = useId();
    return (
        <div className="list-filter">
            <label htmlFor={id}>{label}</label>
            <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>{children}</select>
        </div>
    );
}

export function FilterDate({ label, value, min, max, onChange }) {
    const id = useId();
    return (
        <div className="list-filter">
            <label htmlFor={id}>{label}</label>
            <input id={id} type="date" value={value} min={min || undefined} max={max || undefined} onChange={(event) => onChange(event.target.value)} />
        </div>
    );
}

/*
 * One compact row above a list (2026-11-27, on user request; it was a card about 200px tall):
 * search, then filters, then the result count, page actions and one "Clear filters" that appears
 * only when something is filtered. The search box has its own clear icon. Behaviour is unchanged:
 * pass the result of useListQuery as `query`, and FilterSelects or FilterDates as children.
 */
/** Filters as a flat list: pages often wrap role-specific filters in a fragment. */
function flatten(children) {
    return Children.toArray(children).flatMap((child) => (isValidElement(child) && child.type === Fragment ? flatten(child.props.children) : child ? [child] : []));
}

export default function ListToolbar({ query, searchLabel, resultLabel, actions, children, visibleFilters = 3 }) {
    const searchId = useId();
    const moreId = useId();
    // Lists with many filters show the first few; the rest open on request, and open by themselves
    // when one of them is in use, so an active filter is never hidden.
    const filters = flatten(children);
    const shown = filters.slice(0, visibleFilters);
    const extra = filters.slice(visibleFilters);
    const extraActive = extra.filter((filter) => filter.props?.value).length;
    const [moreOpen, setMoreOpen] = useState(false);
    const showExtra = moreOpen || extraActive > 0;

    function handleSubmit(event) {
        event.preventDefault();
        query.submitSearch();
    }

    return (
        <section className="list-toolbar" aria-label="Search and filters">
            <form className="list-toolbar-search" role="search" onSubmit={handleSubmit}>
                {/* The label stays for screen readers; the placeholder repeats it, so the field still says what it searches. */}
                <label className="sr-only" htmlFor={searchId}>{searchLabel}</label>
                <div className="list-toolbar-input">
                    <Search size={16} aria-hidden="true" />
                    <input
                        id={searchId}
                        type="search"
                        maxLength={100}
                        placeholder={searchLabel}
                        value={query.searchText}
                        onChange={(event) => query.setSearchText(event.target.value)}
                    />
                    {query.searchText && <IconButton icon={X} size={14} label="Clear search" onClick={() => query.setSearchText("")} />}
                </div>
            </form>
            {shown}
            {extra.length > 0 && (
                <Button
                    className="list-toolbar-more"
                    icon={ChevronDown}
                    aria-expanded={showExtra}
                    aria-controls={moreId}
                    disabled={extraActive > 0}
                    onClick={() => setMoreOpen((current) => !current)}
                >
                    {showExtra ? "Fewer filters" : `More filters (${extra.length})`}
                </Button>
            )}
            {extra.length > 0 && showExtra && <div className="list-toolbar-extra" id={moreId}>{extra}</div>}
            <div className="list-toolbar-end">
                <span className="list-toolbar-count" role="status">{resultLabel}</span>
                {query.activeCount > 0 && <Button className="btn-sm" icon={X} onClick={query.clear}>Clear filters</Button>}
                {actions}
            </div>
        </section>
    );
}
