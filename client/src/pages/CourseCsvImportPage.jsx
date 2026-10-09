import { useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, Download, FileUp, RotateCcw, Upload } from "lucide-react";
import { Link } from "react-router-dom";
import axiosClient from "../api/axiosClient.js";
import "./AdminPages.css";

const TEMPLATE = [
    "courseCode,name,creditHours,courseType,faculty,major,recommendedSemester,offeringSeason,prerequisites",
    "CSEN 901,Introduction to Data Systems,3,core,MET,CS,4,Any,",
    "DMET 902,Digital Media Foundations,3,elective,MET,DMET,5,Spring,CSEN 901",
].join("\r\n");

function errorMessage(error) {
    return error.response?.data?.message || "The CSV could not be imported. Check your connection and try again.";
}

export default function CourseCsvImportPage() {
    const inputRef = useRef(null);
    const [file, setFile] = useState(null);
    const [busy, setBusy] = useState(false);
    const [errors, setErrors] = useState([]);
    const [failure, setFailure] = useState("");
    const [result, setResult] = useState(null);

    function selectFile(event) {
        const selected = event.target.files?.[0] || null;
        setFile(selected);
        setErrors([]);
        setFailure("");
        setResult(null);
    }

    function downloadTemplate() {
        const blob = new Blob([TEMPLATE], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = "course-import-template.csv";
        anchor.click();
        URL.revokeObjectURL(url);
    }

    async function submitImport(event) {
        event.preventDefault();
        if (!file || busy) return;

        setBusy(true);
        setErrors([]);
        setFailure("");
        setResult(null);

        try {
            const csv = await file.text();
            const response = await axiosClient.post("/courses/import", csv, {
                headers: { "Content-Type": "text/csv" },
                transformRequest: [(data) => data],
                maxBodyLength: 2 * 1024 * 1024,
            });
            setResult(response.data);
            setFile(null);
            if (inputRef.current) inputRef.current.value = "";
        } catch (requestFailure) {
            const responseErrors = requestFailure.response?.data?.errors;
            setErrors(Array.isArray(responseErrors) ? responseErrors : []);
            setFailure(errorMessage(requestFailure));
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="admin-page">
            <div className="page-title-row">
                <div>
                    <span className="eyebrow">Curriculum management</span>
                    <h1>Import courses from CSV</h1>
                    <p>Upload a course file to validate every row and import the catalogue in one all-or-nothing operation.</p>
                </div>
                <Link className="btn btn-outline-primary" to="/admin/courses"><ArrowLeft size={16} /> Back to catalogue</Link>
            </div>

            <section className="card admin-panel course-import-panel">
                <div className="admin-panel-heading">
                    <div>
                        <h2>Choose a CSV file</h2>
                        <p>New course codes are created; matching codes update the existing course.</p>
                    </div>
                    <button className="btn btn-outline-primary" type="button" onClick={downloadTemplate} disabled={busy}>
                        <Download size={16} /> Download template
                    </button>
                </div>

                <form className="admin-form" onSubmit={submitImport}>
                    <div className="form-field">
                        <label htmlFor="course-csv-file">CSV file</label>
                        <input
                            ref={inputRef}
                            id="course-csv-file"
                            type="file"
                            accept=".csv,text/csv,application/csv"
                            onChange={selectFile}
                            disabled={busy}
                            aria-describedby="course-csv-help"
                            required
                        />
                        <span className="field-hint" id="course-csv-help">
                            Required columns: course code, name, credit hours, course type, faculty/major, recommended semester, offering season, and prerequisites.
                        </span>
                    </div>

                    <div className="course-import-guidance">
                        <strong>Before importing</strong>
                        <p>Use course types <code>core</code>, <code>elective</code>, or <code>huma</code>; seasons Winter, Spring, Summer, or Any; and semesters 1–10. Prerequisites can refer to courses already in the catalogue or included in this file.</p>
                        <p>If any row is invalid, the server returns its row, field, and error, and imports no rows. Correct the file and submit it again.</p>
                    </div>

                    {file && <div className="course-import-file" role="status"><FileUp size={18} /><span><strong>{file.name}</strong><small>{(file.size / 1024).toFixed(1)} KB</small></span></div>}

                    {failure && <div className="alert alert-error" role="alert">{failure}</div>}

                    {errors.length > 0 && (
                        <section className="course-import-errors" aria-labelledby="course-import-errors-title">
                            <h3 id="course-import-errors-title">{errors.length} row {errors.length === 1 ? "error" : "errors"}</h3>
                            <div className="admin-table-wrap">
                                <table className="table admin-table">
                                    <thead><tr><th>Row</th><th>Field</th><th>Error</th></tr></thead>
                                    <tbody>{errors.map((issue, index) => <tr key={`${issue.row}-${issue.field}-${index}`}><td>{issue.row ?? "—"}</td><td>{issue.field || "CSV"}</td><td>{issue.message}</td></tr>)}</tbody>
                                </table>
                            </div>
                        </section>
                    )}

                    {result && (
                        <div className="alert alert-success course-import-result" role="status">
                            <CheckCircle2 size={20} />
                            <div>
                                <strong>{result.message || "Course import completed successfully."}</strong>
                                <p>{result.createdCount ?? 0} created · {result.updatedCount ?? 0} updated</p>
                                {result.createdCodes?.length > 0 && <p><span>Created:</span> {result.createdCodes.join(", ")}</p>}
                                {result.updatedCodes?.length > 0 && <p><span>Updated:</span> {result.updatedCodes.join(", ")}</p>}
                            </div>
                        </div>
                    )}

                    <div className="admin-form-actions">
                        <button className="btn btn-outline-primary" type="button" onClick={() => { setFile(null); setErrors([]); setFailure(""); setResult(null); if (inputRef.current) inputRef.current.value = ""; }} disabled={busy || (!file && errors.length === 0 && !result && !failure)}>
                            <RotateCcw size={16} /> Clear
                        </button>
                        <button className="btn btn-primary" type="submit" disabled={!file || busy}>
                            <Upload size={16} /> {busy ? "Validating and importing…" : "Validate and import"}
                        </button>
                    </div>
                </form>
            </section>
        </div>
    );
}
