import { useId } from "react";
import { Search, X } from "lucide-react";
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

// Pass the result of useListQuery as `query`, and FilterSelects or FilterDates as children.
export default function ListToolbar({ query, searchLabel, resultLabel, actions, children }) {
    const searchId = useId();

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
            {children && <div className="list-toolbar-filters">{children}</div>}
            <div className="list-toolbar-footer">
                <span className="list-toolbar-count" role="status">{resultLabel}</span>
                <div className="list-toolbar-actions">
                    {actions}
                    <Button icon={X} onClick={query.clear} disabled={query.activeCount === 0}>
                        Clear all{query.activeCount > 0 ? ` (${query.activeCount})` : ""}
                    </Button>
                </div>
            </div>
        </section>
    );
}
