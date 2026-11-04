import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import Button from "./Button.jsx";
import Dialog from "./Dialog.jsx";

const ConfirmContext = createContext(null);

export function ConfirmProvider({ children }) {
    const [request, setRequest] = useState(null);
    const resolver = useRef(null);

    const confirm = useCallback((options) => new Promise((resolve) => {
        resolver.current = resolve;
        setRequest(options);
    }), []);

    const settle = useCallback((result) => {
        resolver.current?.(result);
        resolver.current = null;
        setRequest(null);
    }, []);

    const value = useMemo(() => confirm, [confirm]);

    return (
        <ConfirmContext.Provider value={value}>
            {children}
            <Dialog
                open={Boolean(request)}
                onClose={() => settle(false)}
                title={request?.title}
                size="sm"
                footer={<>
                    <Button onClick={() => settle(false)} data-autofocus={request?.danger ? "" : undefined}>{request?.cancelLabel || "Cancel"}</Button>
                    <Button variant={request?.danger ? "danger" : "primary"} onClick={() => settle(true)} data-autofocus={request?.danger ? undefined : ""}>{request?.confirmLabel || "Confirm"}</Button>
                </>}
            >
                {request?.message}
            </Dialog>
        </ConfirmContext.Provider>
    );
}

export function useConfirm() {
    const confirm = useContext(ConfirmContext);
    if (!confirm) throw new Error("useConfirm must be used inside ConfirmProvider.");
    return confirm;
}
