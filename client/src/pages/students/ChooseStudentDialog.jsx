import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, Dialog, FormField, LoadingState } from "../../components/ui";
import "./ChooseStudentDialog.css";

/**
 * Starting work that belongs to one student from a list that isn't about one student (2026-11-27):
 * pick the student here, then open the same page the student's record uses. Shared by "Start a
 * plan" and the advisor's "New extra-hours request". The server still decides eligibility.
 * `note(student)` may return a short remark shown after a student's name, such as "already has a plan".
 */
export default function ChooseStudentDialog({ title, intro, continueLabel, pathFor, note, onClose }) {
    const navigate = useNavigate();
    const [students, setStudents] = useState(null);
    const [loadError, setLoadError] = useState("");
    const [search, setSearch] = useState("");
    const [studentId, setStudentId] = useState("");
    const [fieldError, setFieldError] = useState("");
    const searchRef = useRef(null);
    const ready = Boolean(students);

    useEffect(() => {
        const controller = new AbortController();
        axiosClient.get("/advising-students", { signal: controller.signal })
            .then(({ data }) => setStudents(data.students.filter((student) => student.isActive !== false)))
            .catch((error) => {
                if (!controller.signal.aborted) setLoadError(error.response?.data?.message || "We could not load advising students.");
            });
        return () => controller.abort();
    }, []);

    // The dialog focuses its first control on opening, before the list arrives; move to the search once it can be used.
    useEffect(() => {
        if (ready) searchRef.current?.focus();
    }, [ready]);

    const matches = useMemo(() => {
        const text = search.trim().toLowerCase();
        return (students ?? []).filter((student) => !text
            || student.fullName.toLowerCase().includes(text)
            || String(student.studentId).toLowerCase().includes(text));
    }, [search, students]);

    function submit(event) {
        event.preventDefault();
        if (!studentId) {
            setFieldError("Choose a student.");
            requestAnimationFrame(() => document.querySelector(".choose-student-form select")?.focus());
            return;
        }
        navigate(pathFor(studentId));
    }

    return (
        <Dialog open onClose={onClose} title={title}
            footer={<>
                <Button onClick={onClose}>Cancel</Button>
                <Button variant="primary" type="submit" form="choose-student-form" disabled={!students}>{continueLabel}</Button>
            </>}>
            {loadError ? <Alert tone="error">{loadError}</Alert> : !students ? <LoadingState label="Loading advising students..." /> : (
                <form id="choose-student-form" className="choose-student-form" noValidate onSubmit={submit}>
                    {intro && <p className="muted">{intro}</p>}
                    <FormField label="Find a student" description="Search by name or student ID.">
                        <input ref={searchRef} type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
                    </FormField>
                    <FormField label="Student" required error={fieldError} description={`${matches.length} of ${students.length} active advising students`}>
                        <select size={Math.min(8, Math.max(3, matches.length))} value={studentId} onChange={(event) => { setStudentId(event.target.value); setFieldError(""); }}>
                            {matches.map((student) => {
                                const remark = note?.(student);
                                return <option key={student._id} value={student._id}>{student.fullName} · {student.studentId}{remark ? ` · ${remark}` : ""}</option>;
                            })}
                        </select>
                    </FormField>
                </form>
            )}
        </Dialog>
    );
}
