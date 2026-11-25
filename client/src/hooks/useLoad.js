import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Loads one thing for one part of a page, so a failure there never hides the rest.
 * `load(signal)` returns the data; it runs again when `reload()` is called or `key` changes.
 * Earlier data stays on screen while reloading, and an out-of-date response is ignored.
 */
export default function useLoad(load, { key = "", fallback = "We could not load this." } = {}) {
    const [state, setState] = useState({ data: null, error: "" });
    const [reloadKey, setReloadKey] = useState(0);
    const loadRef = useRef(load);
    loadRef.current = load;

    useEffect(() => {
        const controller = new AbortController();
        setState((current) => ({ ...current, error: "" }));
        Promise.resolve(loadRef.current(controller.signal))
            .then((data) => { if (!controller.signal.aborted) setState({ data, error: "" }); })
            .catch((error) => {
                if (controller.signal.aborted) return;
                const message = error.response?.data?.message || (error.response ? fallback : "We could not reach the server.");
                setState((current) => ({ ...current, error: message }));
            });
        return () => controller.abort();
    }, [key, reloadKey, fallback]);

    const reload = useCallback(() => setReloadKey((current) => current + 1), []);
    return { ...state, reload };
}
