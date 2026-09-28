import HealthCheck from "./pages/HealthCheck.jsx";

// Routing (react-router-dom) gets introduced once the login page and
// role-based dashboards exist. For the scaffold step, a single page
// is enough to prove client <-> API <-> database connectivity.
export default function App() {
    return <HealthCheck />;
}