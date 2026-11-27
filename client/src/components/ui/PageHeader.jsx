import { Fragment, useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { formatDocumentTitle } from "../navigation.js";

/** "Back to course catalogue" → "Course catalogue": a back label read as the parent's name. */
function crumbLabel(label) {
    const text = String(label).replace(/^Back to\s+/i, "");
    return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * The page's single h1, with its trail (2026-11-27, on user request: breadcrumbs for nested pages).
 * `breadcrumbs: [{ label, to }]` lists the parents from the top; with only `back`, that one parent is
 * the trail. Every parent is a link, so returning never depends on the browser's Back button. The
 * current page is not repeated in the trail: the title right below names it.
 */
export default function PageHeader({ title, description, back, breadcrumbs, actions }) {
    // Lets tabs and screen readers tell one record from another.
    useEffect(() => {
        document.title = formatDocumentTitle(title);
    }, [title]);

    const trail = breadcrumbs ?? (back ? [{ label: crumbLabel(back.label), to: back.to }] : []);

    return (
        <header className="ui-page-header">
            {trail.length > 0 && (
                <nav className="ui-breadcrumbs" aria-label="Breadcrumb">
                    <ol>
                        {trail.map((crumb, index) => (
                            <Fragment key={`${crumb.to}-${index}`}>
                                {index > 0 && <li aria-hidden="true" className="ui-breadcrumb-separator"><ChevronRight size={14} /></li>}
                                <li>
                                    {/* The nearest parent keeps the old class, so it is the page's way back. */}
                                    <Link className={index === trail.length - 1 ? "ui-page-back" : undefined} to={crumb.to}>
                                        {/* With one parent the trail is a way back, so it says so. */}
                                        {trail.length === 1 && <ArrowLeft size={14} aria-hidden="true" />}
                                        {crumb.label}
                                    </Link>
                                </li>
                            </Fragment>
                        ))}
                    </ol>
                </nav>
            )}
            <div className="ui-page-header-row">
                <div className="ui-page-header-copy">
                    <h1>{title}</h1>
                    {description && <p>{description}</p>}
                </div>
                {actions && <div className="ui-page-header-actions">{actions}</div>}
            </div>
        </header>
    );
}
