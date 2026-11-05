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
