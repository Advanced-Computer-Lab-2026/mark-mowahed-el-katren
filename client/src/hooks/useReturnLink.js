import { useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { getRoleHome } from "../auth/roleHome.js";
import { getPageTitle } from "../components/navigation.js";

/**
 * A back link for app-wide pages opened from the header or sidebar (Notifications, My profile),
 * so returning never depends on the browser's Back button (2026-11-27). The opener passes
 * `state: { from }`; a direct visit returns to the role's home. Only in-app paths are accepted.
 */
export default function useReturnLink() {
    const { state, pathname } = useLocation();
    const { user } = useAuth();
    const from = typeof state?.from === "string" ? state.from : "";
    const safe = from.startsWith("/") && !from.startsWith("//") && from.split("?")[0] !== pathname && !from.startsWith("/login");
    const to = safe ? from : getRoleHome(user?.permissionRole);
    const title = getPageTitle(to.split("?")[0]);
    return { to, label: title ? `Back to ${title}` : "Back" };
}
