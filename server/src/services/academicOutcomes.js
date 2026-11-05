const SEASON_ORDER = { Winter: 0, Spring: 1, Summer: 2 };

export function termOrder(term) {
    if (!term?.academicYear) return 0;
    const year = Number.parseInt(String(term.academicYear).slice(0, 4), 10) || 0;
    return year * 10 + (SEASON_ORDER[term.season] ?? 0);
}

/** Latest recorded outcome for each Course identity, optionally as of a term. */
export function latestOutcomeByCourse(transcripts, asOfTerm = null) {
    const latest = new Map();
    const ordered = transcripts
        .filter((transcript) => !asOfTerm || termOrder(transcript.academicTerm) <= termOrder(asOfTerm))
        .slice()
        .sort((left, right) => termOrder(left.academicTerm) - termOrder(right.academicTerm));

    for (const transcript of ordered) {
        for (const entry of transcript.entries) {
            const courseId = (entry.course?._id ?? entry.course)?.toString?.();
            if (courseId) latest.set(courseId, { entry, term: transcript.academicTerm });
        }
    }
    return latest;
}
