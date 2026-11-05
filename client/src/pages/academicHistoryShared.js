import { useCallback, useEffect, useState } from "react";
import axiosClient from "../api/axiosClient.js";

export async function downloadTranscript(path, academicYear, filename) {
    const response = await axiosClient.get(path, {
        params: academicYear ? { academicYear } : {},
        responseType: "blob",
    });
    const url = URL.createObjectURL(response.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

// Keeps the current history on screen while another year loads, so the year select keeps focus.
export function useAcademicHistory(path, academicYear) {
    const [history, setHistory] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);
    const retry = useCallback(() => setReloadKey((key) => key + 1), []);

    useEffect(() => {
        const controller = new AbortController();

        async function load() {
            setLoading(true);
            setError("");
            try {
                const { data } = await axiosClient.get(path, {
                    params: academicYear ? { academicYear } : {},
                    signal: controller.signal,
                });
                setHistory(data.academicHistory);
            } catch (requestError) {
                if (controller.signal.aborted) return;
                setError(requestError.response?.data?.message || (requestError.response ? "We could not load the academic history." : "We could not reach the server."));
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }

        load();
        return () => controller.abort();
    }, [academicYear, path, reloadKey]);

    return { history, loading, error, retry };
}
