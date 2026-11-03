import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Alert, EmptyState, ErrorState, LoadingState } from "../../components/ui";
import AcademicHistoryView from "../AcademicHistoryView.jsx";
import { downloadTranscript, useAcademicHistory } from "../AcademicHistoryPage.jsx";
import "../AcademicHistory.css";

function AdvisingHistory({ student }) {
    const [academicYear, setAcademicYear] = useState("");
    const [downloading, setDownloading] = useState(false);
    const [downloadError, setDownloadError] = useState("");
    const { history, loading, error } = useAcademicHistory(`/academic-history/students/${student._id}`, academicYear);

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
        return <div className="card"><ErrorState message={error} /></div>;
    }

    return (
        <div className="academic-history-page">
            {downloadError && <Alert tone="error" onDismiss={() => setDownloadError("")}>{downloadError}</Alert>}
            <AcademicHistoryView
                history={history}
                academicYear={academicYear}
                onAcademicYearChange={setAcademicYear}
                onDownload={handleDownload}
                downloading={downloading}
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
