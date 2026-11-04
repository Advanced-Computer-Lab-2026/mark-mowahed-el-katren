import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useConfirm } from "../components/ui";

/**
 * Warns before unsaved work is lost by following a link or closing the tab. The app uses
 * BrowserRouter, which has no navigation blocker, so links are caught here. The browser's
 * own Back button is not covered.
 */
export default function useUnsavedChanges(hasChanges) {
    const confirm = useConfirm();
    const navigate = useNavigate();

    useEffect(() => {
        if (!hasChanges) return undefined;

        function handleBeforeUnload(event) {
            event.preventDefault();
            event.returnValue = "";
        }

        async function handleClick(event) {
            const link = event.target.closest?.("a[href]");
            if (!link || link.target === "_blank" || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return;
            const url = new URL(link.href);
            if (url.origin !== window.location.origin) return;
            event.preventDefault();
            event.stopPropagation();
            const confirmed = await confirm({
                title: "Discard your changes?",
                message: "You have changes that haven't been saved.",
                confirmLabel: "Discard changes",
                danger: true,
            });
            if (confirmed) navigate(`${url.pathname}${url.search}`);
        }

        window.addEventListener("beforeunload", handleBeforeUnload);
        document.addEventListener("click", handleClick, true);
        return () => {
            window.removeEventListener("beforeunload", handleBeforeUnload);
            document.removeEventListener("click", handleClick, true);
        };
    }, [confirm, hasChanges, navigate]);
}
