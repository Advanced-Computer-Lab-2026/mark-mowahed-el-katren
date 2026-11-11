import { useId } from "react";

// One surface for the related parts of a single record, split by headings and dividers rather than separate cards.
export function Sheet({ children }) {
    return <div className="card ui-sheet">{children}</div>;
}

export function SheetSection({ title, children }) {
    const headingId = useId();
    return (
        <section className="ui-sheet-section" aria-labelledby={headingId}>
            <h2 id={headingId}>{title}</h2>
            {children}
        </section>
    );
}
