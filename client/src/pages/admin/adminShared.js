export const SEMESTERS = Array.from({ length: 10 }, (_, index) => index + 1);

export const COURSE_TYPE_LABELS = { core: "Core", elective: "Elective", huma: "Humanities" };
export const MAJOR_SCOPE_LABELS = { BOTH: "CS and DMET", CS: "CS only", DMET: "DMET only" };
export const SEASONS = ["Winter", "Spring", "Summer"];

// Term dates are stored as midnight UTC, so they are shown in UTC to stay on the chosen day.
const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

export function requestError(error, fallback) {
    return error.response?.data?.message || (error.response ? fallback : "We could not reach the server.");
}

export function formatDate(value) {
    return value ? dateFormat.format(new Date(value)) : "Not set";
}

export function formatTerm(term) {
    return term?.season ? `${term.season} ${term.academicYear}` : "Term unavailable";
}

export function sortTerms(terms) {
    return [...terms].sort((a, b) => b.academicYear.localeCompare(a.academicYear) || SEASONS.indexOf(b.season) - SEASONS.indexOf(a.season));
}

export function isCurrentTerm(term, today = new Date()) {
    return new Date(term.termStartDate) <= today && today <= new Date(term.termEndDate);
}

/** The term the offerings list opens on: the one running now, then the next to start, then the latest. */
export function defaultTerm(terms) {
    const today = new Date();
    const upcoming = terms
        .filter((term) => new Date(term.termStartDate) > today)
        .sort((a, b) => new Date(a.termStartDate) - new Date(b.termStartDate));
    return terms.find((term) => isCurrentTerm(term, today)) ?? upcoming[0] ?? sortTerms(terms)[0] ?? null;
}

export function formatEligibleGroup(group) {
    return `${group.major || "No major"} · Semester ${group.semester}`;
}

export function courseName(course) {
    return course ? `${course.canonicalCode} — ${course.title}` : "Course no longer in the catalogue";
}
