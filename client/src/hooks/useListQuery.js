import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

const SEARCH_KEY = "q";
const SEARCH_DEBOUNCE_MS = 300;

/**
 * The agreed behavior for a searchable, filterable list (see design/ui-ux-agreement.md):
 * text applies after a short pause, filters and Enter apply at once, the URL holds the
 * query so details pages can return to it, and an out-of-date response never replaces a newer one.
 *
 * `load(params, signal)` calls the API and returns the rows. `filterKeys` names the URL
 * parameters besides the text search.
 */
export default function useListQuery({ filterKeys, load, pageKey = null }) {
    const [searchParams, setSearchParams] = useSearchParams();
    const urlSearch = searchParams.get(SEARCH_KEY) ?? "";
    const [searchText, setSearchText] = useState(urlSearch);
    const [rows, setRows] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);
    const pushedSearch = useRef(urlSearch);
    const loadRef = useRef(load);
    loadRef.current = load;

    const keys = [SEARCH_KEY, ...filterKeys];
    const params = Object.fromEntries(keys.filter((key) => searchParams.get(key)).map((key) => [key, searchParams.get(key)]));
    const queryString = new URLSearchParams(params).toString();
    const filters = Object.fromEntries(filterKeys.map((key) => [key, searchParams.get(key) ?? ""]));

    const writeParams = useCallback((changes) => {
        const text = searchText.trim();
        pushedSearch.current = changes[SEARCH_KEY] ?? text;
        const next = new URLSearchParams(searchParams);
        if (pageKey && Object.keys(changes).some((key) => key !== pageKey)) next.delete(pageKey);
        // A filter change also applies any text still waiting on the pause, so only one request is sent.
        for (const [key, value] of Object.entries({ [SEARCH_KEY]: text, ...changes })) {
            if (value) next.set(key, value);
            else next.delete(key);
        }
        setSearchParams(next, { replace: true });
    }, [searchParams, searchText, setSearchParams]);

    useEffect(() => {
        const text = searchText.trim();
        if (text === urlSearch) return undefined;
        const timer = setTimeout(() => writeParams({ [SEARCH_KEY]: text }), SEARCH_DEBOUNCE_MS);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchText, urlSearch]);

    // The URL changed from outside (a link or Back): mirror it in the box.
    useEffect(() => {
        if (urlSearch !== pushedSearch.current) {
            pushedSearch.current = urlSearch;
            setSearchText(urlSearch);
        }
    }, [urlSearch]);

    useEffect(() => {
        const controller = new AbortController();

        async function run() {
            setLoading(true);
            setError("");
            try {
                const nextRows = await loadRef.current(Object.fromEntries(new URLSearchParams(queryString)), controller.signal);
                if (!controller.signal.aborted) setRows(nextRows);
            } catch (requestError) {
                if (controller.signal.aborted) return;
                setError(requestError.response?.data?.message || (requestError.response ? "We could not load this list." : "We could not reach the server."));
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }

        run();
        return () => controller.abort();
    }, [queryString, reloadKey]);

    function clear() {
        pushedSearch.current = "";
        setSearchText("");
        setSearchParams(new URLSearchParams(), { replace: true });
    }

    return {
        filters,
        searchText,
        setSearchText,
        submitSearch: () => {
            if (searchText.trim() !== urlSearch) writeParams({ [SEARCH_KEY]: searchText.trim() });
        },
        setFilter: (key, value) => writeParams({ [key]: value }),
        clear,
        activeCount: Object.keys(params).length,
        search: queryString ? `?${queryString}` : "",
        rows,
        // First load has no rows to show; later loads keep the current rows visible.
        initialLoading: loading && rows === null,
        refreshing: loading && rows !== null,
        error,
        retry: () => setReloadKey((key) => key + 1),
    };
}
