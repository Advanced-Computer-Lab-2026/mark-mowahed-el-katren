import { ArrowLeftRight, BookOpen, Calendar, CalendarDays, ClipboardList, FileMinus2, GraduationCap, History, Layers, LayoutDashboard, LayoutGrid, Mail, UserCog, Users, WalletCards } from "lucide-react";

export const APP_NAME = "GUC Scheduling";

const ROLE_LABELS = {
    normal_student: "Normal student",
    advising_student: "Advising student",
    advisor: "Advisor",
    coordinator: "Coordinator",
    administrator: "Administrator",
};

const MY_SCHEDULE = { path: "/student", label: "My schedule", icon: Calendar, end: true };
// Every role but the administrator writes and reads messages (2026-11-27, on user instruction).
const MESSAGES = { path: "/messages/inbox", label: "Messages", icon: Mail, match: ["/messages"] };

// One sidebar per role. Add a destination only once its feature exists, and name tasks rather than requirements.
const NAV_BY_ROLE = {
    normal_student: [MY_SCHEDULE, MESSAGES],
    advising_student: [
        MY_SCHEDULE,
        { path: "/student/preferences", label: "Preferences", icon: ClipboardList },
        { path: "/student/history", label: "Academic history", icon: GraduationCap },
        { path: "/student/wallet", label: "Wallet", icon: WalletCards },
        { path: "/student/extra-hours", label: "Extra hours", icon: ClipboardList },
        { path: "/student/slot-changes", label: "Slot changes", icon: ArrowLeftRight },
        { path: "/student/graduation-plan", label: "Graduation plan", icon: GraduationCap },
        MESSAGES,
    ],
    advisor: [
        { path: "/advisor", label: "Dashboard", icon: LayoutDashboard, end: true },
        { path: "/advisor/students", label: "Students", icon: Users },
        { path: "/staff/slot-changes", label: "Slot changes", icon: ArrowLeftRight },
        { path: "/advisor/graduation-plans", label: "Graduation plans", icon: GraduationCap },
        MESSAGES,
    ],
    coordinator: [
        { path: "/coordinator", label: "Dashboard", icon: LayoutDashboard, end: true, match: ["/coordinator/extra-hours"] },
        { path: "/staff/students", label: "Students", icon: Users },
        { path: "/coordinator/removal-requests", label: "Removal requests", icon: FileMinus2 },
        { path: "/staff/schedule-activity", label: "Schedule activity", icon: History },
        { path: "/staff/extra-hours-financials", label: "Extra-hours financials", icon: WalletCards },
        { path: "/coordinator/advisors", label: "Advisors", icon: UserCog, match: ["/coordinator/advisor-assignments"] },
        { path: "/coordinator/schedule-groups", label: "Schedule groups", icon: LayoutGrid },
        { path: "/staff/slot-changes", label: "Slot changes", icon: ArrowLeftRight },
        { path: "/coordinator/graduation-plans", label: "Graduation plans", icon: GraduationCap },
        MESSAGES,
    ],
    administrator: [
        { path: "/admin", label: "Dashboard", icon: LayoutDashboard, end: true },
        { path: "/staff/students", label: "Students", icon: Users },
        { path: "/staff/schedule-activity", label: "Schedule activity", icon: History },
        { path: "/staff/extra-hours-financials", label: "Extra-hours financials", icon: WalletCards },
        { path: "/admin/courses", label: "Course catalogue", icon: BookOpen },
        { path: "/admin/terms", label: "Academic terms", icon: CalendarDays },
        { path: "/admin/offerings", label: "Course offerings", icon: Layers },
    ],
};

// Most specific paths first: the first match names the browser tab.
const PAGE_TITLES = [
    ["/coordinator/graduation-plans/exit-exams", "Exit-exam requests"],
    ["/coordinator/graduation-plans", "Graduation plans"],
    ["/advisor/graduation-plans", "Graduation plans"],
    ["/student/graduation-plan", "My graduation plan"],
    ["/student/slot-changes", "My slot changes"],
    ["/staff/slot-changes", "Slot-change requests"],
    ["/student/extra-hours", "Extra hours"],
    ["/advisor/extra-hours", "Extra-hours requests"],
    ["/coordinator/extra-hours", "Extra-hours requests"],
    ["/coordinator/removal-requests", "Mandatory-course removal requests"],
    ["/staff/extra-hours-financials", "Extra-hours financials"],
    ["/staff/schedule-activity", "Schedule activity"],
    ["/student/preferences", "Preferences"],
    ["/student/history", "Academic history"],
    ["/student/wallet", "Wallet"],
    ["/student", "My schedule"],
    ["/advisor/students", "Students"],
    ["/advisor", "Dashboard"],
    ["/coordinator/advisor-assignments", "Assign advisors"],
    ["/coordinator/advisors", "Advisors"],
    ["/coordinator/schedule-groups", "Schedule groups"],
    ["/messages/new", "New message"],
    ["/messages/sent", "Sent messages"],
    ["/messages", "Messages"],
    ["/coordinator", "Dashboard"],
    ["/staff/students", "Students"],
    ["/admin/courses/import", "Import courses"],
    ["/admin/courses", "Course catalogue"],
    ["/admin/terms", "Academic terms"],
    ["/admin/offerings", "Course offerings"],
    ["/admin", "Dashboard"],
    ["/profile", "My profile"],
];

function isWithin(pathname, path) {
    return pathname === path || pathname.startsWith(`${path}/`);
}

export function getNavItems(permissionRole) {
    return NAV_BY_ROLE[permissionRole] ?? [];
}

export function isNavItemActive(item, pathname) {
    if (item.end) return pathname === item.path || (item.match ?? []).some((path) => isWithin(pathname, path));
    return [item.path, ...(item.match ?? [])].some((path) => isWithin(pathname, path));
}

export function getRoleLabel(permissionRole) {
    return ROLE_LABELS[permissionRole] ?? "User";
}

export function getInitials(fullName) {
    return fullName.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();
}

export function formatDocumentTitle(title) {
    return `${title} · ${APP_NAME}`;
}

export function getDocumentTitle(pathname) {
    const match = PAGE_TITLES.find(([path]) => isWithin(pathname, path));
    return match ? `${match[1]} · ${APP_NAME}` : APP_NAME;
}
