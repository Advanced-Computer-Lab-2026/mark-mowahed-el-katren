import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { getRoleHome } from "../auth/roleHome.js";
import { formatDocumentTitle, getRoleLabel } from "../components/navigation.js";

function RouteStatus({ title, message }) {
    const { user } = useAuth();

    // Otherwise the tab keeps the name of the page this address would have been.
    useEffect(() => {
        document.title = formatDocumentTitle(title);
    }, [title]);

    return (
        <section className="route-status">
            <h1>{title}</h1>
            <p>{message}</p>
            <Link className="btn btn-primary" to={getRoleHome(user.permissionRole)}>Go to my home page</Link>
        </section>
    );
}

export function NotFoundPage() {
    return <RouteStatus title="Page not found" message="This address doesn't match a page. It may be mistyped or out of date." />;
}

export function NoAccessPage() {
    const { user } = useAuth();
    return <RouteStatus title="You don't have access to this page" message={`This page isn't available to your ${getRoleLabel(user.permissionRole).toLowerCase()} account.`} />;
}
