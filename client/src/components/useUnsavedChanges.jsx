import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ConfirmDialog } from "./Dialog.jsx";

/** Guard dialog close, app navigation links and browser reload/close. */
export default function useUnsavedChanges(dirty, busy = false) {
    const navigate = useNavigate();
    const state = useRef({ dirty, busy });
    state.current = { dirty, busy };
    const [pendingLeave, setPendingLeave] = useState(null);
    function requestLeave(action) {
        if (state.current.busy) return;
        if (state.current.dirty) setPendingLeave(() => action); else action();
    }
    useEffect(() => {
        const beforeUnload = (event) => {
            if (!state.current.dirty && !state.current.busy) return;
            event.preventDefault(); event.returnValue = "";
        };
        const followLink = (event) => {
            const anchor = event.target.closest?.("a[href]");
            if (!anchor || anchor.target === "_blank" || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
                || (!state.current.dirty && !state.current.busy)) return;
            const url = new URL(anchor.href);
            if (url.href === location.href || url.protocol !== "http:" && url.protocol !== "https:") return;
            event.preventDefault(); event.stopPropagation();
            if (state.current.busy) return;
            setPendingLeave(() => () => url.origin === location.origin ? navigate(url.pathname + url.search + url.hash) : location.assign(url.href));
        };
        window.addEventListener("beforeunload", beforeUnload);
        document.addEventListener("click", followLink, true);
        return () => { window.removeEventListener("beforeunload", beforeUnload); document.removeEventListener("click", followLink, true); };
    }, [navigate]);
    return {
        requestLeave,
        markSaved: () => { state.current.dirty = false; state.current.busy = false; },
        discardDialog: <ConfirmDialog open={Boolean(pendingLeave)} title="Discard unsaved changes?" confirmLabel="Discard changes"
            onClose={() => setPendingLeave(null)} onConfirm={() => { const action = pendingLeave; setPendingLeave(null); state.current.dirty = false; action(); }}>
            <p>Your entered information will be lost. Cancel to keep editing.</p>
        </ConfirmDialog>,
    };
}
