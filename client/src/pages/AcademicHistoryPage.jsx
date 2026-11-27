import { useState } from "react";
import { Alert, Button, ErrorState, LoadingState } from "../components/ui";
import AcademicHistoryView from "./AcademicHistoryView.jsx";
import { downloadTranscript, useAcademicHistory } from "./academicHistoryShared.js";
import WorkspaceHeader from "../components/patterns/WorkspaceHeader.jsx";

export default function AcademicHistoryPage() {
    const [academicYear, setAcademicYear] = useState("");
    const [downloading, setDownloading] = useState(false);
    const [downloadError, setDownloadError] = useState("");
    const { history, loading, error, retry } = useAcademicHistory("/academic-history/me", academicYear);

    async function handleDownload() {
        setDownloading(true);
        setDownloadError("");
        const studentId = history.student.studentId || "student";
        const suffix = academicYear ? `-${academicYear.replace("/", "-")}` : "";
        try {
            await downloadTranscript("/academic-history/me/pdf", academicYear, `transcript-${studentId}${suffix}.pdf`);
        } catch {
            setDownloadError("We could not download the transcript.");
        } finally {
            setDownloading(false);
        }
    }

    return (
        <div>
            <WorkspaceHeader workspace="academicRecord" title="Academic history" />
            {downloadError && <Alert tone="error" onDismiss={() => setDownloadError("")}>{downloadError}</Alert>}
            {error && history && (
                <Alert tone="error" action={<Button className="btn-sm" onClick={retry}>Try again</Button>}>{error} The courses below may be out of date.</Alert>
            )}
            {history ? (
                <AcademicHistoryView
                    history={history}
                    academicYear={academicYear}
                    onAcademicYearChange={setAcademicYear}
                    onDownload={handleDownload}
                    downloading={downloading}
                    updating={loading}
                    showCandidates={false}
                />
            ) : error ? <ErrorState message={error} onRetry={retry} /> : <LoadingState label="Loading academic history..." />}
        </div>
    );
}
