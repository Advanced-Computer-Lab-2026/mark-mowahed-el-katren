import { useEffect, useId, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { IconButton } from "../../components/ui";

// A little longer than the closing animation in motion.css.
const CLOSE_MS = 170;

/**
 * A search button that opens into a search bar, sliding out from the button to the left.
 * It starts open when there is already a search. Escape clears the text, then closes it.
 * Its space is kept while closed, so nothing around it moves.
 */
export function ExpandingSearch({ value, onChange, label, placeholder }) {
    const inputId = useId();
    const inputRef = useRef(null);
    const buttonRef = useRef(null);
    const [state, setState] = useState(value ? "open" : "closed");

    useEffect(() => {
        if (state === "open") inputRef.current?.focus();
        if (state !== "closing") return undefined;
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const timer = window.setTimeout(() => {
            setState("closed");
            requestAnimationFrame(() => buttonRef.current?.focus());
        }, reduced ? 0 : CLOSE_MS);
        return () => window.clearTimeout(timer);
    }, [state]);

    function close() {
        onChange("");
        setState("closing");
    }

    function onKeyDown(event) {
        if (event.key === "Enter") event.preventDefault();
        if (event.key !== "Escape") return;
        event.preventDefault();
        if (value) onChange("");
        else close();
    }

    // Leaving an empty search closes it; a search with text stays visible.
    function onBlur(event) {
        if (!value && !event.currentTarget.contains(event.relatedTarget)) close();
    }

    return (
        <div className="mail-search">
            {state === "closed" ? (
                // A plain button, because IconButton can't take a ref in React 18.
                <button ref={buttonRef} type="button" className="ui-icon-button" aria-label={label} title={label} aria-expanded="false" onClick={() => setState("open")}>
                    <Search size={18} aria-hidden="true" />
                </button>
            ) : (
                <div className={`mail-search-field ${state === "closing" ? "is-closing" : ""}`} role="search" onBlur={onBlur}>
                    <Search className="mail-search-icon" size={16} aria-hidden="true" />
                    <label className="sr-only" htmlFor={inputId}>{label}</label>
                    <input
                        ref={inputRef}
                        id={inputId}
                        type="search"
                        value={value}
                        placeholder={placeholder}
                        onChange={(event) => onChange(event.target.value)}
                        onKeyDown={onKeyDown}
                    />
                    <IconButton icon={X} size={16} label="Close search" onClick={close} />
                </div>
            )}
        </div>
    );
}

/** The thin bar above a mailbox list: filters on the left, actions and search on the right. */
export default function MailToolbar({ children, actions }) {
    return (
        <div className="card mail-toolbar">
            <div className="mail-toolbar-start">{children}</div>
            <div className="mail-toolbar-end">{actions}</div>
        </div>
    );
}
