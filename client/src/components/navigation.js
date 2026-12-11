import { BookOpenCheck, Calendar, Car, GraduationCap, History, Inbox, LayoutDashboard, Mail, ScrollText, Settings2, Users, WalletCards } from "lucide-react";

export const APP_NAME = "GUC Scheduling";

const ROLE_LABELS = {
    normal_student: "Normal student",
    advising_student: "Advising student",
    advisor: "Advisor",
    coordinator: "Coordinator",
    administrator: "Administrator",
};

/*
 * Workspaces (2026-11-27, on user request). The sidebar answers "where am I working?" and a
 * workspace's tabs answer "what am I working on?", instead of one sidebar item per requirement.
 * Every tab is still its own route, so old links, filters in the address and Back keep working.
 * `roles` limits a tab; a workspace with one tab for a role shows no tab row.
 */
const WORKSPACES = {
    overview: { title: "Overview", icon: LayoutDashboard, tabs: [
        { to: "/advisor", label: "Overview", roles: ["advisor"], end: true },
        { to: "/coordinator", label: "Overview", roles: ["coordinator"], end: true },
        { to: "/admin", label: "Overview", roles: ["administrator"], end: true },
    ] },
    students: { title: "Students", icon: Users, tabs: [
        { to: "/advisor/students", label: "Students", roles: ["advisor"] },
        { to: "/staff/students", label: "Students", roles: ["coordinator", "administrator"] },
    ] },
    requests: {
        title: "Requests",
        description: "Student requests that need a decision, and the decisions already made.",
        icon: Inbox,
        tabs: [
            { to: "/coordinator/extra-hours", label: "Extra hours", roles: ["coordinator"] },
            { to: "/staff/slot-changes", label: "Slot changes", roles: ["advisor", "coordinator"] },
            { to: "/advisor/extra-hours", label: "Extra hours", roles: ["advisor"] },
            { to: "/coordinator/removal-requests", label: "Mandatory-course removals", roles: ["coordinator"] },
        ],
    },
    graduation: {
        title: "Graduation plans",
        description: "Plans for students within a year of graduating, and the exit exams they depend on.",
        icon: GraduationCap,
        tabs: [
            { to: "/advisor/graduation-plans", label: "Plans", roles: ["advisor"] },
            { to: "/coordinator/graduation-plans", label: "Plans", roles: ["coordinator"], end: true },
            { to: "/coordinator/graduation-plans/exit-exams", label: "Exit exams", roles: ["coordinator"] },
        ],
    },
    records: {
        title: "Records",
        description: "What has happened: schedule processing and extra-hours payments.",
        icon: History,
        tabs: [
            { to: "/staff/schedule-activity", label: "Schedule activity", roles: ["coordinator", "administrator"] },
            { to: "/staff/extra-hours-financials", label: "Extra-hours financials", roles: ["coordinator", "administrator"] },
        ],
    },
    administration: {
        title: "Administration",
        description: "Who advises whom, and the schedule groups normal students join.",
        icon: Settings2,
        tabs: [
            { to: "/coordinator/advisors", label: "Advisors", roles: ["coordinator"] },
            { to: "/coordinator/advisor-assignments", label: "Advisor assignments", roles: ["coordinator"] },
            { to: "/coordinator/schedule-groups", label: "Schedule groups", roles: ["coordinator"] },
        ],
    },
    academicSetup: {
        title: "Academic setup",
        description: "The course catalogue, academic terms and the offerings each term publishes.",
        icon: BookOpenCheck,
        tabs: [
            { to: "/admin/offerings", label: "Course offerings", roles: ["administrator"] },
            { to: "/admin/courses", label: "Course catalogue", roles: ["administrator"] },
            { to: "/admin/terms", label: "Academic terms", roles: ["administrator"] },
        ],
    },
    mySchedule: {
        title: "My schedule",
        icon: Calendar,
        tabs: [
            { to: "/student", label: "Weekly schedule", roles: ["normal_student", "advising_student"], end: true },
            { to: "/student/preferences", label: "Preferences", roles: ["advising_student"] },
            { to: "/student/slot-changes", label: "Slot-change requests", roles: ["advising_student"] },
        ],
    },
    // Carpooling (Sprint 3, Member 8): for normal and advising students. Tabs are real routes.
    carpool: {
        title: "Carpool",
        description: "Share a ride to and from campus around your class times.",
        icon: Car,
        tabs: [
            { to: "/student/carpool", label: "Find a ride", roles: ["normal_student", "advising_student"], end: true },
            { to: "/student/carpool/journeys", label: "My journeys", roles: ["normal_student", "advising_student"] },
            { to: "/student/carpool/drive", label: "Drive", roles: ["normal_student", "advising_student"] },
        ],
    },
    payments: {
        title: "Payments",
        description: "Extra-hours requests, what you paid and your wallet.",
        icon: WalletCards,
        tabs: [
            { to: "/student/extra-hours", label: "Extra-hours requests", roles: ["advising_student"], end: true },
            { to: "/student/extra-hours/history", label: "Financial history", roles: ["advising_student"] },
            { to: "/student/wallet", label: "Wallet", roles: ["advising_student"] },
        ],
    },
    academicRecord: {
        title: "Academic record",
        description: "Your results so far and your plan to graduate.",
        icon: ScrollText,
        tabs: [
            { to: "/student/history", label: "Academic history", roles: ["advising_student"] },
            { to: "/student/graduation-plan", label: "Graduation plan", roles: ["advising_student"] },
        ],
    },
    // The mailbox (2026-11-27, on user instruction): its Inbox and Sent tabs live in the page itself,
    // so the workspace has one tab and `match` keeps the sidebar item active on every mailbox page.
    messages: {
        title: "Messages",
        icon: Mail,
        match: ["/messages"],
        tabs: [
            { to: "/messages/inbox", label: "Messages", roles: ["normal_student", "advising_student", "advisor", "coordinator", "administrator"] },
        ],
    },
};

// The sidebar for each role, in the order of daily work.
const SIDEBAR = {
    normal_student: ["mySchedule", "carpool", "messages"],
    advising_student: ["mySchedule", "payments", "academicRecord", "carpool", "messages"],
    advisor: ["overview", "students", "requests", "graduation", "messages"],
    coordinator: ["overview", "students", "requests", "graduation", "records", "administration", "messages"],
    // Administrators have the mailbox since Sprint 3 direct conversations; they still can't write broadcasts.
    administrator: ["overview", "students", "records", "academicSetup", "messages"],
};

/** A workspace as one role sees it: `{ title, description, tabs }`, or null. */
export function getWorkspace(id, permissionRole) {
    const workspace = WORKSPACES[id];
    if (!workspace) return null;
    const tabs = workspace.tabs.filter((tab) => !tab.roles || tab.roles.includes(permissionRole));
    return tabs.length ? { ...workspace, tabs } : null;
}

const ROLE_HOMES = ["/student", "/advisor", "/coordinator", "/admin"];

// A sidebar item opens the workspace's first tab and stays active on all of its tabs.
const NAV_BY_ROLE = Object.fromEntries(Object.entries(SIDEBAR).map(([role, ids]) => [role, ids.map((id) => {
    const workspace = getWorkspace(id, role);
    const [first, ...rest] = workspace.tabs;
    const label = workspace.tabs.length === 1 && id === "requests" ? "Requests" : workspace.title;
    // Only a role's home address is a prefix of other pages, so only it needs an exact match.
    const end = ROLE_HOMES.includes(first.to);
    return { path: first.to, label, icon: workspace.icon, end, match: [...rest.map((tab) => tab.to), ...(workspace.match ?? [])] };
})]));

/** Items split into consecutive `{ group, items }` blocks. Ungrouped items form one block with no heading. */
export function getNavGroups(permissionRole) {
    const groups = [];
    for (const item of getNavItems(permissionRole)) {
        const last = groups[groups.length - 1];
        if (last && last.group === (item.group ?? null)) last.items.push(item);
        else groups.push({ group: item.group ?? null, items: [item] });
    }
    return groups;
}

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
    ["/student/carpool/journeys", "My journeys"],
    ["/student/carpool/drive", "Drive"],
    ["/student/carpool", "Find a ride"],
    ["/student", "My schedule"],
    ["/advisor/students", "Students"],
    ["/advisor", "Overview"],
    ["/coordinator/advisor-assignments", "Advisor assignments"],
    ["/coordinator/advisors", "Advisors"],
    ["/coordinator/schedule-groups", "Schedule groups"],
    ["/messages/new", "New message"],
    ["/messages/sent", "Sent messages"],
    ["/messages/conversations", "Conversations"],
    ["/messages/reports", "Message reports"],
    ["/messages", "Messages"],
    ["/coordinator", "Overview"],
    ["/staff/students", "Students"],
    ["/admin/courses/import", "Import courses"],
    ["/admin/courses", "Course catalogue"],
    ["/admin/terms", "Academic terms"],
    ["/admin/offerings", "Course offerings"],
    ["/admin", "Overview"],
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

/** The page's name for a back link ("Dashboard", "Students"), or null when unknown. */
export function getPageTitle(pathname) {
    return PAGE_TITLES.find(([path]) => isWithin(pathname, path))?.[1] ?? null;
}

export function getDocumentTitle(pathname) {
    const match = PAGE_TITLES.find(([path]) => isWithin(pathname, path));
    return match ? `${match[1]} · ${APP_NAME}` : APP_NAME;
}
