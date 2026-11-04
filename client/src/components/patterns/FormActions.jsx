import { Alert } from "../ui";
import "./FormActions.css";

// The save controls of a long form. They stay in view while scrolling, with the save error beside them.
export default function FormActions({ error, hint, children }) {
    return (
        <div className="form-actions">
            <div className="form-actions-message">
                {error ? <Alert tone="error">{error}</Alert> : hint && <span className="muted">{hint}</span>}
            </div>
            {children}
        </div>
    );
}
