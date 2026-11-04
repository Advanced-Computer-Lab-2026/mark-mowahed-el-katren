import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext.jsx";
import { getRoleHome } from "./roleHome.js";
import { NoAccessPage } from "../pages/RouteStatusPages.jsx";

function LoadingScreen() {
    return (
        <div className="session-loading" role="status" aria-live="polite">
            <div className="loading-mark">GUC</div>
            <div>
                <strong>Preparing your workspace</strong>
                <span>Checking your session...</span>
            </div>
        </div>
    );
}

export function ProtectedRoute({ allowedRoles }) {
    const { user, loading } = useAuth();
    const location = useLocation();

    if (loading) return <LoadingScreen />;
    if (!user) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
    if (allowedRoles && !allowedRoles.includes(user.permissionRole)) {
        return <NoAccessPage />;
    }

    return <Outlet />;
}

export function PublicOnlyRoute() {
    const { user, loading } = useAuth();
    const location = useLocation();

    if (loading) return <LoadingScreen />;
    if (user) return <Navigate to={location.state?.from || getRoleHome(user.permissionRole)} replace />;
    return <Outlet />;
}
