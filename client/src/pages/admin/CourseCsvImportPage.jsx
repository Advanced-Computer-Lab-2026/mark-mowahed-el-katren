import { useRef, useState } from "react";
import { Download, FileUp, Upload } from "lucide-react";
import { Link } from "react-router-dom";
import { showFeedback } from "../../api/actionFeedback.js";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, FormField, PageHeader } from "../../components/ui";
import "./Admin.css";

const TEMPLATE = [
    "Course code,Name,Credit hours,Course type,Faculty,Major,Recommended semester,Offering season,Prerequisites",
    "CSEN 901,Introduction to Data Systems,3,core,MET,CS,4,Any,",
    "DMET 902,Digital Media Foundations,3,elective,MET,DMET,5,Spring,CSEN 901",
].join("\r\n");

function downloadTemplate() {
    const url = URL.createObjectURL(new Blob([TEMPLATE], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "course-import-template.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    showFeedback({ title: "File downloaded" });
}

export default function CourseCsvImportPage() {
    const inputRef = useRef(null);
    const [file, setFile] = useState(null);
    const [busy, setBusy] = useState(false);
    const [rowErrors, setRowErrors] = useState([]);
    const [failure, setFailure] = useState("");
    const [result, setResult] = useState(null);

    function selectFile(event) {
        setFile(event.target.files?.[0] || null);
        setRowErrors([]);
        setFailure("");
        setResult(null);
    }

    async function submit(event) {
        event.preventDefault();
        if (!file) {
            setFailure("Choose a CSV file first.");
            return;
        }
        setBusy(true);
        setRowErrors([]);
        setFailure("");
        setResult(null);
        try {
            const { data } = await axiosClient.post("/courses/import", await file.text(), {
                headers: { "Content-Type": "text/csv" },
                transformRequest: [(body) => body],
                maxBodyLength: 2 * 1024 * 1024,
            });
            setResult(data);
            setFile(null);
            if (inputRef.current) inputRef.current.value = "";
        } catch (error) {
            const issues = error.response?.data?.errors;
            setRowErrors(Array.isArray(issues) ? issues : []);
            setFailure(error.response?.data?.message || "The file could not be imported. Check your connection and try again.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="admin-reading">
            <PageHeader
                title="Import courses"
                back={{ to: "/admin/courses", label: "Back to course catalogue" }}
                actions={<Button icon={Download} onClick={downloadTemplate}>Download template</Button>}
            />

            <div className="admin-sections">
                <form className="card admin-card" noValidate onSubmit={submit}>
                    <FormField label="CSV file" required description="New codes create courses, and existing codes update them. If any row is invalid, nothing is imported.">
                        <input ref={inputRef} type="file" accept=".csv,text/csv,application/csv" disabled={busy} onChange={selectFile} />
                    </FormField>
                    {file && (
                        <p className="admin-import-file" role="status">
                            <FileUp size={16} aria-hidden="true" /> <strong>{file.name}</strong> <span className="muted">{(file.size / 1024).toFixed(1)} KB</span>
                        </p>
                    )}
                    <p className="admin-card-note">
                        Types: core, elective or huma. Seasons: Winter, Spring, Summer or Any. Semesters: 1 to 10. Prerequisites can be in the catalogue or in the same file.
                    </p>
                    {failure && <Alert tone="error">{failure}</Alert>}
                    <div><Button variant="primary" type="submit" icon={Upload} loading={busy}>Check and import</Button></div>
                </form>

                {rowErrors.length > 0 && (
                    <section className="card admin-list-wrap" aria-label={`${rowErrors.length} row errors`}>
                        <table className="table admin-list">
                            <thead><tr><th scope="col">Row</th><th scope="col">Field</th><th scope="col">Problem</th></tr></thead>
                            <tbody>
                                {rowErrors.map((issue, index) => (
                                    <tr key={`${issue.row}-${issue.field}-${index}`}>
                                        <td>{issue.row ?? "—"}</td>
                                        <td>{issue.field || "File"}</td>
                                        <td>{issue.message}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </section>
                )}

                {result && (
                    <Alert tone="success" className="admin-import-result">
                        <strong>{result.message || "Import complete."}</strong>
                        <p>{result.createdCount ?? 0} created · {result.updatedCount ?? 0} updated</p>
                        {result.createdCodes?.length > 0 && <p>Created: {result.createdCodes.join(", ")}</p>}
                        {result.updatedCodes?.length > 0 && <p>Updated: {result.updatedCodes.join(", ")}</p>}
                        <p><Link to="/admin/courses">View the catalogue</Link></p>
                    </Alert>
                )}
            </div>
        </div>
    );
}
