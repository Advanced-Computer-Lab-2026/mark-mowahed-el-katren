export function getRoleHome(permissionRole) {
    if (permissionRole === "normal_student" || permissionRole === "advising_student") {
        return "/student";
    }
    if (permissionRole === "advisor") return "/advisor";
    if (permissionRole === "coordinator") return "/coordinator";
    if (permissionRole === "administrator") return "/admin";
    return "/profile";
}

// The address areas each role may open. Keep in step with the ProtectedRoute groups in App.jsx.
// An address missing from here only means signing in goes to the home page instead: the routes and API still decide access.
const SHARED_AREAS = ["/profile", "/notifications", "/messages"];
const STUDENT_RECORD_REDIRECTS = ["/staff/student-preferences", "/staff/student-schedules", "/staff/academic-history"];
const ROLE_AREAS = {
    advising_student: ["/student"],
    advisor: ["/advisor", ...STUDENT_RECORD_REDIRECTS],
    coordinator: ["/coordinator", "/staff"],
    administrator: ["/admin", "/staff"],
};

function canOpen(permissionRole, pathname) {
    // Everything below /student is for advising students, so normal students only have the page itself.
    if (permissionRole === "normal_student" && pathname === "/student") return true;
    return [...SHARED_AREAS, ...(ROLE_AREAS[permissionRole] ?? [])].some((area) => pathname === area || pathname.startsWith(`${area}/`));
}

/** Where to go after signing in: the saved address if this person may open it, otherwise their home page. */
export function getPathAfterLogin(permissionRole, savedPath) {
    const isInternal = typeof savedPath === "string" && savedPath.startsWith("/") && !savedPath.startsWith("//");
    if (isInternal && canOpen(permissionRole, savedPath.split("?")[0])) return savedPath;
    return getRoleHome(permissionRole);
}
