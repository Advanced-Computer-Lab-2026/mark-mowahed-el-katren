import { useMemo, useState } from "react";
import { ChevronRight, Plus, Search } from "lucide-react";
import { Button } from "../../components/ui";

// Rows shown in a group before "Show all".
const SHOWN = 4;
const TYPE_LABELS = { elective: "Elective", huma: "Humanities" };

// The student's semester (and any above it), then one folded group of earlier semesters not yet
// passed, then courses with no recommended semester.
function groupKey(course, currentSemester) {
    const semester = course.recommendedSemester;
    if (!Number.isInteger(semester)) return "other";
    return semester >= currentSemester ? semester : "earlier";
}

function groupTitle(key, currentSemester) {
    if (key === "other") return "No recommended semester";
    if (key === "earlier") return "Earlier semesters, not yet passed";
    return key === currentSemester ? `Semester ${key} · this semester` : `Semester ${key}`;
}

const GROUP_RANK = { earlier: 1, other: 2 };

/** How a course would sit against the hours: "fits · 22 of 24" or "2 h over". Only a hint: the server still decides. */
function fit(hours, remaining, used, limit) {
    if (remaining === null || !Number.isInteger(hours)) return null;
    const left = remaining - hours;
    if (left < 0) return { ok: false, text: `${-left} h over` };
    return { ok: true, text: limit === null || used === null ? "fits" : `fits · ${used + hours} of ${limit}` };
}

/** Earlier semesters, highest first, each under a small heading. */
function bySemester(items) {
    const semesters = [...new Set(items.map((course) => course.recommendedSemester))].sort((a, b) => b - a);
    return semesters.map((semester) => ({ semester, items: items.filter((course) => course.recommendedSemester === semester) }));
}

/**
 * The courses an advisor can add, grouped so it never becomes one long list: the student's
 * current semester comes first and open, earlier unpassed semesters share one folded group, each
 * group shows a few rows, and search or the filters narrow everything.
 */
export default function EligibleCoursePicker({ courses, currentSemester, remaining, used = null, limit = null, saving, onAdd }) {
    const [q, setQ] = useState("");
    const [type, setType] = useState("all");
    const [fitsOnly, setFitsOnly] = useState(false);
    const [openGroups, setOpenGroups] = useState(null);
    const [expanded, setExpanded] = useState(() => new Set());

    const text = q.trim().toLowerCase();
    const filtered = courses.filter((course) => {
        if (text && !`${course.canonicalCode} ${course.title}`.toLowerCase().includes(text)) return false;
        if (type === "core" && course.courseType !== "core") return false;
        if (type === "elective" && course.courseType === "core") return false;
        if (fitsOnly && fit(course.creditHours, remaining, used, limit)?.ok === false) return false;
        return true;
    });

    // Highest semester first, down to the lowest, then anything without a semester.
    const groups = useMemo(() => {
        const byKey = new Map();
        for (const course of filtered) {
            const key = groupKey(course, currentSemester);
            byKey.set(key, [...(byKey.get(key) ?? []), course]);
        }
        const rank = (key) => GROUP_RANK[key] ?? -key;
        return [...byKey.entries()].sort(([a], [b]) => rank(a) - rank(b)).map(([key, items]) => ({ key, items }));
    }, [filtered, currentSemester]);

    // Until the advisor opens or closes a group, only the first one is open.
    const opened = openGroups ?? new Set(groups.length ? [groups[0].key] : []);
    const narrowing = Boolean(text) || type !== "all" || fitsOnly;

    function toggleGroup(key) {
        const next = new Set(opened);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        setOpenGroups(next);
    }

    function toggleExpanded(key) {
        setExpanded((current) => {
            const next = new Set(current);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    }

    return (
        <div className="course-picker">
            <div className="course-picker-tools">
                <label className="course-picker-search">
                    <Search size={16} aria-hidden="true" />
                    <span className="sr-only">Search eligible courses</span>
                    <input type="search" value={q} placeholder="Search code or name" onChange={(event) => setQ(event.target.value)} />
                </label>
                <div className="course-picker-filters" role="group" aria-label="Show">
                    {[["all", "All"], ["core", "Core"], ["elective", "Electives"]].map(([value, label]) => (
                        <Button key={value} className="btn-sm" aria-pressed={type === value} onClick={() => setType(value)}>{label}</Button>
                    ))}
                    {remaining !== null && (
                        <Button className="btn-sm" aria-pressed={fitsOnly} onClick={() => setFitsOnly((current) => !current)}>Only what fits</Button>
                    )}
                </div>
            </div>

            {groups.length === 0 ? (
                <p className="draft-note course-picker-empty">No eligible course matches. Clear the search or a filter.</p>
            ) : (
                <div className="course-picker-groups">
                    {groups.map(({ key, items }) => {
                        // While searching or filtering, every matching group is open and shown in full.
                        const isOpen = narrowing || opened.has(key);
                        const showAll = narrowing || expanded.has(key);
                        // Earlier semesters list highest first, so "Show all" reveals the lower ones.
                        const ordered = key === "earlier" ? bySemester(items).flatMap((section) => section.items) : items;
                        const visible = showAll ? ordered : ordered.slice(0, SHOWN);
                        const sections = key === "earlier" ? bySemester(visible) : [{ semester: null, items: visible }];
                        const panelId = `course-group-${key}`;
                        return (
                            <section className={`course-group ${isOpen ? "is-open" : ""}`} key={key}>
                                <h3>
                                    <button type="button" className="course-group-head" aria-expanded={isOpen} aria-controls={panelId} onClick={() => toggleGroup(key)} disabled={narrowing}>
                                        <ChevronRight className="course-group-chevron" size={16} aria-hidden="true" />
                                        <span>{groupTitle(key, currentSemester)}</span>
                                        <span className="course-group-count">{key === "earlier" ? `(${items.length})` : `${items.length} ${items.length === 1 ? "course" : "courses"}`}</span>
                                    </button>
                                </h3>
                                {isOpen && (
                                    <div id={panelId} className="course-group-body">
                                        {sections.map((section) => (
                                        <div key={section.semester ?? "all"}>
                                        {section.semester !== null && <h4 className="course-subgroup">Semester {section.semester}</h4>}
                                        <ul className="course-list">
                                            {section.items.map((course) => {
                                                const hint = fit(course.creditHours, remaining, used, limit);
                                                const typeLabel = TYPE_LABELS[course.courseType];
                                                return (
                                                    <li className="course-item" key={course.offeringId}>
                                                        <span className="course-code">{course.canonicalCode}</span>
                                                        <span className="course-name">
                                                            <span title={course.title}>{course.title}{typeLabel && <span className="badge course-type">{typeLabel}</span>}</span>
                                                            {course.prerequisites?.length > 0 && <small>after {course.prerequisites.join(", ")}</small>}
                                                        </span>
                                                        <span className="course-hours">{course.creditHours} h</span>
                                                        <span className={`course-fit ${hint && !hint.ok ? "is-over" : ""}`}>{hint?.text}</span>
                                                        <Button
                                                            className="btn-sm"
                                                            icon={Plus}
                                                            aria-label={`Add ${course.canonicalCode}`}
                                                            loading={saving === course.offeringId}
                                                            disabled={Boolean(saving) && saving !== course.offeringId}
                                                            onClick={() => onAdd(course.offeringId)}
                                                        >
                                                            Add
                                                        </Button>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                        </div>
                                        ))}
                                        {items.length > SHOWN && !narrowing && (
                                            <button type="button" className="course-group-more" aria-expanded={showAll} onClick={() => toggleExpanded(key)}>
                                                {showAll ? "Show fewer" : `Show all ${items.length}`}
                                            </button>
                                        )}
                                    </div>
                                )}
                            </section>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
