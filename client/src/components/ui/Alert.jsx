import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import IconButton from "./IconButton.jsx";

const TONE_ICONS = { error: CircleAlert, success: CircleCheck, warning: TriangleAlert, info: Info };

export default function Alert({ tone = "info", action, onDismiss, className = "", children }) {
    const Icon = TONE_ICONS[tone];
    const urgent = tone === "error" || tone === "warning";

    return (
        <div className={`alert alert-${tone} ui-alert ${className}`.trim()} role={urgent ? "alert" : "status"}>
            <Icon size={16} aria-hidden="true" />
            <div className="ui-alert-body">{children}</div>
            {action && <div className="ui-alert-action">{action}</div>}
            {onDismiss && <IconButton icon={X} size={14} label="Dismiss message" onClick={onDismiss} />}
        </div>
    );
}
