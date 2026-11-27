/**
 * One CSV cell: quoted, with quotes doubled, and with a leading apostrophe on text a spreadsheet
 * would otherwise run as a formula (=, +, -, @, tab, return). Matches the server's financial export.
 */
export function csvCell(value) {
    const text = String(value ?? "");
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
}
