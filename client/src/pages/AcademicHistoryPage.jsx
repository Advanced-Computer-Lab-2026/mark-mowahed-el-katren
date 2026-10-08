import { useEffect, useState } from "react";
import axiosClient from "../api/axiosClient.js";
import AcademicHistoryView from "./AcademicHistoryView.jsx";
import "./AcademicHistory.css";

async function downloadTranscript(path, academicYear, filename) {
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

export function useAcademicHistory(path, academicYear) {
    const [history, setHistory] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let cancelled = false;

        async function load() {
            setLoading(true);
            setError("");
            try {
                const { data } = await axiosClient.get(path, {
                    params: academicYear ? { academicYear } : {},
                });
                if (!cancelled) setHistory(data.academicHistory);
            } catch (requestError) {
                if (!cancelled) {
                    setHistory(null);
                    setError(requestError.response?.data?.message || "Could not load academic history.");
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        load();
        return () => {
            cancelled = true;
        };
    }, [academicYear, path]);

    return { history, loading, error };
}

export default function AcademicHistoryPage() {
    const [academicYear, setAcademicYear] = useState("");
    const [downloading, setDownloading] = useState(false);
    const [downloadError, setDownloadError] = useState("");
    const { history, loading, error } = useAcademicHistory("/academic-history/me", academicYear);

    async function handleDownload() {
        if (!history) return;
        setDownloading(true);
        setDownloadError("");
        const studentId = history.student.studentId || "student";
        const suffix = academicYear ? `-${academicYear.replace("/", "-")}` : "";
        try {
            await downloadTranscript(
                "/academic-history/me/pdf",
                academicYear,
                `transcript-${studentId}${suffix}.pdf`
            );
        } catch {
            setDownloadError("Could not download the transcript.");
        } finally {
            setDownloading(false);
        }
    }

    return (
        <section className="academic-history-page">
            <header className="academic-history-heading">
                <div>
                    <span className="academic-history-eyebrow">Advising</span>
                    <h1>Academic history</h1>
                    <p>Review completed courses, your current schedule, and what is still remaining.</p>
                </div>
            </header>
            {(error || downloadError) && <div className="academic-history-message academic-history-error" role="alert">{error || downloadError}</div>}
            {loading ? <div className="state" role="status">Loading academic history…</div> : history && (
                <AcademicHistoryView
                    history={history}
                    academicYear={academicYear}
                    onAcademicYearChange={setAcademicYear}
                    onDownload={handleDownload}
                    downloading={downloading}
                    showCandidates={false}
                />
            )}
        </section>
    );
}

export { downloadTranscript };
