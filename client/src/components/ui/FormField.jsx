import { Children, cloneElement, useId } from "react";
import { CircleAlert } from "lucide-react";

export default function FormField({ label, required = false, description, error, children }) {
    const generatedId = useId();
    const control = Children.only(children);
    const id = control.props.id || generatedId;
    const descriptionId = description ? `${id}-description` : undefined;
    const errorId = error ? `${id}-error` : undefined;
    const describedBy = [control.props["aria-describedby"], descriptionId, errorId].filter(Boolean).join(" ") || undefined;

    return (
        <div className="form-field">
            <label htmlFor={id}>
                {label}
                {required && <span className="form-field-required" aria-hidden="true">*</span>}
            </label>
            {cloneElement(control, {
                id,
                required: required || control.props.required,
                "aria-describedby": describedBy,
                "aria-invalid": error ? true : undefined,
            })}
            {description && <span className="field-hint" id={descriptionId}>{description}</span>}
            {error && <span className="field-error" id={errorId}><CircleAlert size={13} aria-hidden="true" /> {error}</span>}
        </div>
    );
}
