import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

export default function PageHeader({ title, description, back, actions }) {
    return (
        <header className="ui-page-header">
            {back && <Link className="ui-page-back" to={back.to}><ArrowLeft size={16} aria-hidden="true" /> {back.label}</Link>}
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
