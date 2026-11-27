import { useEffect } from "react";
import { useAuth } from "../../auth/AuthContext.jsx";
import { formatDocumentTitle, getWorkspace } from "../navigation.js";
import { PageHeader } from "../ui";
import SectionTabs from "./SectionTabs.jsx";

/**
 * The top of a page that is one tab of a workspace (2026-11-27): the workspace's title and the
 * tabs, so the sidebar says where you are working and the tabs what you are working on.
 * `title` names this tab for the browser tab; `note` is a line that only applies to this tab.
 * A workspace with a single tab for this role shows `title` as the heading and no tab row.
 */
export default function WorkspaceHeader({ workspace: id, title, description, note, actions }) {
    const { user } = useAuth();
    const workspace = getWorkspace(id, user?.permissionRole);
    const tabbed = workspace && workspace.tabs.length > 1;

    // PageHeader names the tab after the workspace; the specific page is more useful there.
    useEffect(() => {
        document.title = formatDocumentTitle(title);
    });

    return <>
        <PageHeader
            title={tabbed ? workspace.title : title}
            description={tabbed ? workspace.description ?? description : description}
            actions={actions}
        />
        {tabbed && <SectionTabs label={workspace.title} items={workspace.tabs.map(({ to, label, end }) => ({ to, label, end }))} />}
        {(note || (tabbed && workspace.description && description)) && <p className="workspace-note">{note ?? description}</p>}
    </>;
}
