import { useId, useLayoutEffect, useRef } from "react";
import { X } from "lucide-react";
import IconButton from "./IconButton.jsx";

export default function Dialog({ open, onClose, title, size = "md", footer, busy = false, children }) {
    const dialogRef = useRef(null);
    const titleId = useId();

    useLayoutEffect(() => {
        const dialog = dialogRef.current;
        if (!open || !dialog) return undefined;

        const previouslyFocused = document.activeElement;
        dialog.showModal();
        dialog.querySelector("[data-autofocus]")?.focus();
        return () => {
            if (dialog.open) dialog.close();
            // React may already have removed the dialog, so the browser can't restore focus for us.
            if (previouslyFocused?.isConnected) previouslyFocused.focus();
        };
    }, [open]);

    function handleCancel(event) {
        // Escape: let the owner decide, so a saving dialog stays open.
        event.preventDefault();
        if (!busy) onClose();
    }

    if (!open) return null;

    return (
        <dialog ref={dialogRef} className={`ui-dialog ui-dialog-${size}`} aria-labelledby={titleId} onCancel={handleCancel}>
            <div className="ui-dialog-header">
                <h2 id={titleId}>{title}</h2>
                <IconButton icon={X} label="Close" onClick={onClose} disabled={busy} />
            </div>
            <div className="ui-dialog-body">{children}</div>
            {footer && <div className="ui-dialog-footer">{footer}</div>}
        </dialog>
    );
}
