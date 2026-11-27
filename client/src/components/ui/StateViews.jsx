import { CircleAlert, LoaderCircle } from "lucide-react";
import Button from "./Button.jsx";

export function LoadingState({ label = "Loading..." }) {
    return (
        <div className="ui-state ui-state-loading" role="status">
            <LoaderCircle className="btn-spinner" size={18} aria-hidden="true" />
            <span>{label}</span>
        </div>
    );
}

export function EmptyState({ icon: Icon, title, description, action }) {
    return (
        <div className="ui-state">
            {Icon && <Icon className="ui-state-icon" size={24} aria-hidden="true" />}
            <strong>{title}</strong>
            {description && <span>{description}</span>}
            {action && <div className="ui-state-action">{action}</div>}
        </div>
    );
}

export function ErrorState({ message, onRetry }) {
    return (
        <div className="ui-state" role="alert">
            <CircleAlert className="ui-state-icon" size={24} aria-hidden="true" />
            <strong>{message}</strong>
            {onRetry && <div className="ui-state-action"><Button onClick={onRetry}>Try again</Button></div>}
        </div>
    );
}

/**
 * The heading for a record page that could not load: "Course not found" when the server said so,
 * otherwise the usual title. The address stays visible, so the heading carries the outcome.
 */
export function recordTitle(title, message) {
    if (!message || !/not found/i.test(message)) return title;
    const sentence = String(message).trim().replace(/\.$/, "");
    return sentence.length <= 60 ? sentence : `${title} not found`;
}
