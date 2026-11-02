import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import "./Dialog.css";

let openDialogCount = 0;
let originalBodyOverflow = "";

/** Native modal supplies focus trapping/inert background; close stays controlled. */
export default function Dialog({ open, title, description, onClose, busy = false, wide = false, children, footer }) {
    const ref = useRef(null);
    const titleId = useId();
    const descriptionId = useId();
    useEffect(() => {
        const dialog = ref.current;
        if (!open) return;
        const previousFocus = document.activeElement;
        if (openDialogCount === 0) originalBodyOverflow = document.body.style.overflow;
        openDialogCount += 1;
        document.body.style.overflow = "hidden";
        if (!dialog.open) dialog.showModal();
        dialog.querySelector("[data-autofocus]")?.focus();
        return () => {
            if (dialog.open) dialog.close();
            openDialogCount -= 1;
            if (openDialogCount === 0) document.body.style.overflow = originalBodyOverflow;
            if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
        };
    }, [open]);
    if (!open) return null;
    return createPortal(<dialog ref={ref} className={`app-dialog${wide ? " app-dialog-wide" : ""}`} aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined} aria-busy={busy}
        onCancel={(event) => { event.preventDefault(); event.stopPropagation(); if (!busy) onClose(); }}
        onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.preventDefault(); event.stopPropagation();
            if (!busy) onClose();
        }}
        onKeyUp={(event) => {
            // The matching keyup can land on the parent after a child closes.
            // Suppress its default so one Escape never dismisses two dialogs.
            if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); }
        }}
        onClick={(event) => {
            if (event.target !== ref.current || busy) return;
            const rect = ref.current.getBoundingClientRect();
            if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
        }}>
        <header className="app-dialog-header"><div><h2 id={titleId}>{title}</h2>{description && <p id={descriptionId}>{description}</p>}</div>
            <button type="button" className="btn dialog-close" aria-label={`Close ${title}`} disabled={busy} onClick={onClose}><X size={18} /></button></header>
        <div className="app-dialog-body">{children}</div>
        {footer && <footer className="app-dialog-footer">{footer}</footer>}
    </dialog>, document.body);
}

export function ConfirmDialog({ open, title, children, confirmLabel = "Confirm", onConfirm, onClose, busy = false, danger = true }) {
    return <Dialog open={open} title={title} onClose={onClose} busy={busy} footer={<>
        <button type="button" className="btn" data-autofocus disabled={busy} onClick={onClose}>Cancel</button>
        <button type="button" className={`btn ${danger ? "btn-danger" : "btn-primary"}`} disabled={busy} onClick={onConfirm}>{busy ? "Saving…" : confirmLabel}</button>
    </>}>{children}</Dialog>;
}
