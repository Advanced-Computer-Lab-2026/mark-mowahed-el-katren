import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Alert, Button, EmptyState, ErrorState, LoadingState } from "../../components/ui";
import AcademicHistoryView from "../AcademicHistoryView.jsx";
import { downloadTranscript, useAcademicHistory } from "../academicHistoryShared.js";

function AdvisingHistory({ student }) {
    const [academicYear, setAcademicYear] = useState("");
    const [downloading, setDownloading] = useState(false);
    const [downloadError, setDownloadError] = useState("");
    const { history, loading, error, retry } = useAcademicHistory(`/academic-history/students/${student._id}`, academicYear);

    async function handleDownload() {
        setDownloading(true);
        setDownloadError("");
        const suffix = academicYear ? `-${academicYear.replace("/", "-")}` : "";
        try {
            await downloadTranscript(`/academic-history/students/${student._id}/pdf`, academicYear, `transcript-${student.studentId || student._id}${suffix}.pdf`);
        } catch {
            setDownloadError("We could not download the transcript.");
        } finally {
            setDownloading(false);
        }
    }

    if (!history) {
        if (loading) return <LoadingState label="Loading academic history..." />;
        return <div className="card"><ErrorState message={error} onRetry={retry} /></div>;
    }

    return (
        <div>
            {downloadError && <Alert tone="error" onDismiss={() => setDownloadError("")}>{downloadError}</Alert>}
            {error && <Alert tone="error" action={<Button className="btn-sm" onClick={retry}>Try again</Button>}>{error} The courses below may be out of date.</Alert>}
            <AcademicHistoryView
                history={history}
                academicYear={academicYear}
                onAcademicYearChange={setAcademicYear}
                onDownload={handleDownload}
                downloading={downloading}
                updating={loading}
                showCandidates
            />
        </div>
    );
}

export default function StudentHistorySection() {
    const { student } = useOutletContext();

    if (student.studentType !== "advising") {
        return <div className="card"><EmptyState title="Academic history is for advising students" description="This is a normal student, so there's no advising history to show." /></div>;
    }
    return <AdvisingHistory student={student} />;
}
