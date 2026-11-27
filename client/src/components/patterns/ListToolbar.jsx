import { useId, useRef, useState } from "react";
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

/**
 * Pass the result of useListQuery as `query`, and FilterSelects or FilterDates as children.
 * A list with many filters shows only the most used ones as children and puts the rest in
 * `moreFilters`, behind one "All filters" button. `chips` lists what is applied, so a filter
 * behind the button is never hidden: `{ key, label, onRemove }`.
 */
export default function ListToolbar({ query, searchLabel, resultLabel, actions, children, moreFilters, moreActiveCount = 0, chips }) {
    const searchId = useId();
    const moreId = useId();
    const [moreOpen, setMoreOpen] = useState(false);
    const chipsRef = useRef(null);

    // The chip's button is about to disappear, so keep the keyboard in the chip list.
    function removeChip(chip) {
        chip.onRemove();
        requestAnimationFrame(() => chipsRef.current?.focus());
    }

    function handleSubmit(event) {
        event.preventDefault();
        query.submitSearch();
    }

    return (
        <section className="card list-toolbar" aria-label="Search and filters">
            <form className="list-toolbar-search" role="search" onSubmit={handleSubmit}>
                <label htmlFor={searchId}>{searchLabel}</label>
                <div className="list-toolbar-input">
                    <Search size={16} aria-hidden="true" />
                    <input
                        id={searchId}
                        type="search"
                        maxLength={100}
                        value={query.searchText}
                        onChange={(event) => query.setSearchText(event.target.value)}
                    />
                    {query.searchText && <IconButton icon={X} size={14} label="Clear search" onClick={() => query.setSearchText("")} />}
                </div>
            </form>
            {(children || moreFilters) && (
                <div className="list-toolbar-filters">
                    {children}
                    {moreFilters && (
                        <div className="list-filter">
                            <span className="list-filter-label" aria-hidden="true">More</span>
                            <button type="button" className="list-more-toggle" aria-expanded={moreOpen} aria-controls={moreId} onClick={() => setMoreOpen((open) => !open)}>
                                <span>All filters{moreActiveCount > 0 ? ` (${moreActiveCount})` : ""}</span>
                                <ChevronDown size={16} aria-hidden="true" />
                            </button>
                        </div>
                    )}
                </div>
            )}
            {moreFilters && moreOpen && <div className="list-toolbar-more" id={moreId} role="group" aria-label="More filters">{moreFilters}</div>}
            {chips ? (
                <div className="list-toolbar-footer">
                    <div className="list-active" ref={chipsRef} tabIndex={-1} role="group" aria-label="Active filters">
                        {chips.length > 0 && <span className="list-active-label">Active filters</span>}
                        {chips.map((chip) => (
                            <button type="button" className="list-chip" key={chip.key} title={chip.label} aria-label={`Remove filter: ${chip.label}`} onClick={() => removeChip(chip)}>
                                <span>{chip.label}</span>
                                <X size={14} aria-hidden="true" />
                            </button>
                        ))}
                        {query.activeCount > 0 && <button type="button" className="list-clear" onClick={query.clear}>Clear all</button>}
                    </div>
                    <div className="list-toolbar-actions">
                        <span className="list-toolbar-count" role="status">{resultLabel}</span>
                        {actions}
                    </div>
                </div>
            ) : (
                <div className="list-toolbar-footer">
                    <span className="list-toolbar-count" role="status">{resultLabel}</span>
                    <div className="list-toolbar-actions">
                        {actions}
                        <Button variant="tertiary" icon={X} onClick={query.clear} disabled={query.activeCount === 0}>
                            Clear all{query.activeCount > 0 ? ` (${query.activeCount})` : ""}
                        </Button>
                    </div>
                </div>
            )}
        </section>
    );
}
