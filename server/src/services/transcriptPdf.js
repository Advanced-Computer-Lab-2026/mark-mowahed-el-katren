import PDFDocument from "pdfkit";

function outcomeLabel(outcome) {
    if (outcome === "passed") return "Passed";
    if (outcome === "failed") return "Failed";
    if (outcome === "unattended") return "Unattended";
    return outcome;
}

function gradeLabel(course) {
    if (course.outcome === "unattended" || course.grade === null || course.grade === undefined) {
        return "-";
    }
    return Number(course.grade).toFixed(1);
}

/**
 * Streams an academic transcript PDF for the history already built for the
 * selected year, or for every attended year when no year was selected.
 */
export function streamTranscriptPdf(res, history) {
    const student = history.student;
    const yearSuffix = history.transcript.academicYear
        ? `-${history.transcript.academicYear.replace("/", "-")}`
        : "";
    const filename = `transcript-${student.studentId || student._id}${yearSuffix}.pdf`;

    const doc = new PDFDocument({ margin: 50, size: "A4" });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    doc.pipe(res);

    doc.fontSize(18).text("German University in Cairo", { align: "left" });
    doc.moveDown(0.2);
    doc.fontSize(13).text("MET Faculty - Academic Transcript");
    doc.moveDown();

    const lines = [
        `Name: ${student.fullName}`,
        `Student ID: ${student.studentId || "Not recorded"}`,
        `Email: ${student.email}`,
        `Faculty: ${student.faculty || "MET"}`,
        `Major: ${student.major || "Undeclared"}`,
        `Current semester: ${student.currentSemester ?? "Not recorded"}`,
    ];
    doc.fontSize(11);
    for (const line of lines) {
        doc.text(line);
    }

    doc.moveDown();
    const scope = history.transcript.academicYear
        ? `Academic year ${history.transcript.academicYear}`
        : "All attended academic years";
    doc.fontSize(12).text(scope);
    doc.moveDown(0.5);

    if (history.transcript.years.length === 0) {
        doc.fontSize(11).text("No attended academic years are on record.");
    }

    for (const year of history.transcript.years) {
        doc.moveDown(0.4);
        doc.fontSize(13).text(year.academicYear);
        for (const term of year.terms) {
            doc.moveDown(0.2);
            doc.fontSize(12).text(term.season);
            if (term.courses.length === 0) {
                doc.fontSize(10).text("No courses recorded.");
                continue;
            }
            for (const course of term.courses) {
                doc.fontSize(10).text(
                    `${course.canonicalCode}  ${course.title}  ${course.creditHours} hrs  Grade ${gradeLabel(course)}  ${outcomeLabel(course.outcome)}`
                );
            }
        }
    }

    doc.moveDown(2);
    doc.fontSize(9).fillColor("#555555").text(`Generated ${new Date().toISOString()}`);
    doc.end();
}
