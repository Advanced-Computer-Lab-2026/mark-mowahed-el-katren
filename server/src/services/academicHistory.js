import Course from "../models/Course.js";
import StudentSchedule from "../models/StudentSchedule.js";
import Transcript from "../models/Transcript.js";

const SEASON_ORDER = { Winter: 0, Spring: 1, Summer: 2 };
const COURSE_FIELDS = "canonicalCode title creditHours courseType majorScope recommendedSemester majorSemesterOverrides isActive";

function idKey(id) {
    return id?.toString?.() ?? "";
}

function termOrder(term) {
    if (!term?.academicYear) {
        return 0;
    }

    const year = Number.parseInt(String(term.academicYear).slice(0, 4), 10) || 0;
    return year * 10 + (SEASON_ORDER[term.season] ?? 0);
}

function courseOfferedToStudent(course, major) {
    if (!course?.isActive || course.courseType === "elective") {
        return false;
    }

    if (!major) {
        return course.majorScope === "BOTH";
    }

    return course.majorScope === "BOTH" || course.majorScope === major;
}

function courseSnapshot(course) {
    if (!course?.canonicalCode) {
        return null;
    }

    return {
        courseId: course._id,
        canonicalCode: course.canonicalCode,
        title: course.title,
        creditHours: course.creditHours,
    };
}

function entryView(entry, term) {
    const course = courseSnapshot(entry.course);
    if (!course) {
        return null;
    }

    return {
        ...course,
        grade: entry.outcome === "unattended" ? null : entry.grade,
        outcome: entry.outcome,
        academicYear: term?.academicYear ?? null,
        season: term?.season ?? null,
    };
}

function latestOutcomeByCourse(transcripts) {
    const latest = new Map();
    const ordered = transcripts
        .slice()
        .sort((left, right) => termOrder(left.academicTerm) - termOrder(right.academicTerm));

    for (const transcript of ordered) {
        for (const entry of transcript.entries) {
            const courseId = idKey(entry.course?._id ?? entry.course);
            if (!courseId) {
                continue;
            }
            latest.set(courseId, { entry, term: transcript.academicTerm });
        }
    }

    return latest;
}

function flagsFromTranscripts(transcripts) {
    const byStudent = new Map();
    for (const transcript of transcripts) {
        const key = idKey(transcript.student);
        if (!byStudent.has(key)) {
            byStudent.set(key, []);
        }
        byStudent.get(key).push(transcript);
    }

    const flags = new Map();
    for (const [studentId, docs] of byStudent) {
        const failedSeason = docs.some(
            (doc) => doc.entries.filter((entry) => entry.outcome === "failed").length > 2
        );
        const latest = latestOutcomeByCourse(docs);
        const unattended = [...latest.values()].some((item) => item.entry.outcome === "unattended");
        flags.set(studentId, { unattended, failedSeason });
    }

    return flags;
}

function buildTranscriptView(transcripts, academicYear) {
    const grouped = new Map();

    for (const transcript of transcripts) {
        const term = transcript.academicTerm;
        if (!term?.academicYear) {
            continue;
        }
        if (academicYear && term.academicYear !== academicYear) {
            continue;
        }
        if (!grouped.has(term.academicYear)) {
            grouped.set(term.academicYear, []);
        }
        grouped.get(term.academicYear).push(transcript);
    }

    const years = [...grouped.entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([year, docs]) => ({
            academicYear: year,
            terms: docs
                .slice()
                .sort((left, right) => termOrder(left.academicTerm) - termOrder(right.academicTerm))
                .map((doc) => ({
                    season: doc.academicTerm.season,
                    courses: doc.entries
                        .map((entry) => entryView(entry, doc.academicTerm))
                        .filter(Boolean)
                        .sort((left, right) => left.canonicalCode.localeCompare(right.canonicalCode)),
                })),
        }));

    return {
        academicYear: academicYear || null,
        years,
    };
}

/**
 * Completed, current and remaining courses for one advising student, plus the
 * attended-year transcript. Mandatory candidates are the latest failed or
 * unattended attempt that was never later passed.
 */
export async function buildAcademicHistory(student, { academicYear = null, includeMandatoryCandidates = false } = {}) {
    const [transcripts, schedules, catalogue] = await Promise.all([
        Transcript.find({ student: student._id })
            .populate("academicTerm", "academicYear season termStartDate")
            .populate("entries.course", COURSE_FIELDS),
        StudentSchedule.find({ student: student._id })
            .populate({
                path: "entries.offering",
                populate: { path: "course", select: COURSE_FIELDS },
            })
            .populate("academicTerm", "academicYear season"),
        Course.find({ isActive: true, courseType: { $ne: "elective" } }).select(COURSE_FIELDS),
    ]);

    const latest = latestOutcomeByCourse(transcripts);
    const passedIds = new Set(
        [...latest.entries()]
            .filter(([, item]) => item.entry.outcome === "passed")
            .map(([courseId]) => courseId)
    );

    const completed = [...latest.values()]
        .filter((item) => item.entry.outcome === "passed")
        .map((item) => entryView(item.entry, item.term))
        .filter(Boolean)
        .sort((left, right) => {
            const yearCompare = (left.academicYear || "").localeCompare(right.academicYear || "");
            return yearCompare || left.canonicalCode.localeCompare(right.canonicalCode);
        });

    const current = [];
    const currentIds = new Set();
    for (const schedule of schedules) {
        for (const scheduleEntry of schedule.entries) {
            const course = scheduleEntry.offering?.course;
            const courseId = idKey(course?._id);
            if (!courseId || passedIds.has(courseId) || currentIds.has(courseId)) {
                continue;
            }
            const snapshot = courseSnapshot(course);
            if (!snapshot) {
                continue;
            }
            currentIds.add(courseId);
            current.push({
                ...snapshot,
                academicYear: schedule.academicTerm?.academicYear ?? null,
                season: schedule.academicTerm?.season ?? null,
            });
        }
    }
    current.sort((left, right) => left.canonicalCode.localeCompare(right.canonicalCode));

    const remaining = catalogue
        .filter((course) => courseOfferedToStudent(course, student.major))
        .filter((course) => !passedIds.has(idKey(course._id)) && !currentIds.has(idKey(course._id)))
        .map((course) => ({
            ...courseSnapshot(course),
            recommendedSemester: student.major
                ? course.recommendedSemesterFor(student.major)
                : course.recommendedSemester,
        }))
        .filter((course) => course.canonicalCode)
        .sort((left, right) =>
            (left.recommendedSemester ?? 0) - (right.recommendedSemester ?? 0)
            || left.canonicalCode.localeCompare(right.canonicalCode)
        );

    const attendedYears = [...new Set(
        transcripts
            .filter((transcript) => transcript.entries.length > 0 && transcript.academicTerm?.academicYear)
            .map((transcript) => transcript.academicTerm.academicYear)
    )].sort();

    const history = {
        student: {
            _id: student._id,
            studentId: student.studentId ?? null,
            fullName: student.fullName,
            email: student.email,
            major: student.major ?? null,
            currentSemester: student.currentSemester ?? null,
            faculty: student.faculty ?? null,
        },
        attendedYears,
        completed,
        current,
        remaining,
        transcript: buildTranscriptView(transcripts, academicYear),
    };

    if (includeMandatoryCandidates) {
        history.mandatoryCandidates = [...latest.values()]
            .filter((item) => item.entry.outcome === "failed" || item.entry.outcome === "unattended")
            .map((item) => entryView(item.entry, item.term))
            .filter(Boolean)
            .sort((left, right) => left.canonicalCode.localeCompare(right.canonicalCode));
    }

    return history;
}

/**
 * Latest transcript outcome per course for one student, as the advising draft needs it:
 * codes of passed courses (prerequisites are codes), and IDs of passed and mandatory
 * candidate courses (latest attempt failed or unattended).
 */
export async function transcriptOutcomesForStudent(studentId) {
    const transcripts = await Transcript.find({ student: studentId })
        .populate("academicTerm", "academicYear season")
        .populate("entries.course", "canonicalCode");

    const passedCodes = new Set();
    const passedCourseIds = new Set();
    const mandatoryCourseIds = new Set();

    for (const [courseId, { entry }] of latestOutcomeByCourse(transcripts)) {
        if (entry.outcome === "passed") {
            passedCourseIds.add(courseId);
            if (entry.course?.canonicalCode) {
                passedCodes.add(entry.course.canonicalCode);
            }
        } else {
            mandatoryCourseIds.add(courseId);
        }
    }

    return { passedCodes, passedCourseIds, mandatoryCourseIds };
}

export async function transcriptFlagsForStudents(studentIds) {
    if (!studentIds.length) {
        return new Map();
    }

    const transcripts = await Transcript.find({ student: { $in: studentIds } })
        .populate("academicTerm", "academicYear season")
        .select("student academicTerm entries");

    return flagsFromTranscripts(transcripts);
}

export async function studentIdsForTranscriptReason(reason) {
    const transcripts = await Transcript.find({})
        .populate("academicTerm", "academicYear season")
        .select("student academicTerm entries");
    const flags = flagsFromTranscripts(transcripts);
    const ids = [];

    for (const [studentId, flag] of flags) {
        if (reason === "unattended" && flag.unattended) {
            ids.push(studentId);
        }
        if (reason === "failed_season" && flag.failedSeason) {
            ids.push(studentId);
        }
    }

    return ids;
}
