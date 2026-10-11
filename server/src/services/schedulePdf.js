import PDFDocument from "pdfkit";

const DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];

const typeLabel = (type) => (type ? type.charAt(0).toUpperCase() + type.slice(1) : "");

function termLabel(term) {
    if (!term || typeof term !== "object") return "";
    return [term.season, term.academicYear].filter(Boolean).join(" ");
}

/**
 * Streams a student's processed weekly schedule as a PDF.
 * `sessions` come from buildSessions(); callers must already have verified the schedule is processed.
 */
export function streamSchedulePdf(res, { student, schedule }) {
    const term = termLabel(schedule.academicTerm);
    const termSuffix = term ? `-${term.replace(/\s+/g, "-").replace(/\//g, "-")}` : "";
    const filename = `schedule-${student.studentId || student._id}${termSuffix}.pdf`;

    const doc = new PDFDocument({ margin: 50, size: "A4" });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    doc.pipe(res);

    doc.fontSize(18).text("German University in Cairo");
    doc.moveDown(0.2);
    doc.fontSize(13).text("Weekly Schedule");
    doc.moveDown();

    doc.fontSize(11);
    doc.text(`Name: ${student.fullName}`);
    doc.text(`Student ID: ${student.studentId || "Not recorded"}`);
    if (term) doc.text(`Term: ${term}`);
    doc.text(`Status: Processed`);

    const sessions = schedule.sessions || [];
    if (sessions.length === 0) {
        doc.moveDown();
        doc.text("No sessions on record.");
    }

    for (const day of DAYS) {
        const items = sessions
            .filter((s) => s.day === day)
            .sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)));
        if (items.length === 0) continue;

        doc.moveDown();
        doc.fontSize(12).fillColor("#000000").text(day, { underline: true });
        for (const s of items) {
            doc.fontSize(10).text(
                `${s.startTime} - ${s.endTime}   ${s.courseCode}  ${s.courseName}   ${typeLabel(s.type)}   ${s.room || "TBA"}${
                    s.isBiweekly ? " (Bi-weekly)" : ""
                }`
            );
        }
    }

    doc.moveDown(2);
    doc.fontSize(9).fillColor("#555555").text(`Generated ${new Date().toISOString()}`);
    doc.end();
}
