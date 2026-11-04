import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

/**
 * Shows a success message passed from the previous page: navigate(path, { state: { notice } }).
 * It is removed from the history entry at once, so a refresh doesn't show it again.
 */
export default function useLocationNotice() {
    const { state, pathname, search } = useLocation();
    const navigate = useNavigate();
    const [notice, setNotice] = useState(state?.notice ?? "");

    useEffect(() => {
        if (!state?.notice) return;
        setNotice(state.notice);
        navigate(`${pathname}${search}`, { replace: true, state: null });
    }, [navigate, pathname, search, state]);

    return [notice, useCallback(() => setNotice(""), [])];
}
