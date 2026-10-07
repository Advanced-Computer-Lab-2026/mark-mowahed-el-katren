export function getRoleHome(permissionRole) {
    if (permissionRole === "normal_student" || permissionRole === "advising_student") {
        return "/student";
    }
    if (permissionRole === "advisor") return "/advisor";
    if (permissionRole === "coordinator") return "/coordinator";
    if (permissionRole === "administrator") return "/admin/courses";
    return "/profile";
}
