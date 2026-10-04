import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Layout from "./components/Layout";
import StudentDashboard from "./pages/StudentDashboard";
import AdvisorDashboard from "./pages/AdvisorDashboard";
import CoordinatorDashboard from "./pages/CoordinatorDashboard";
import HealthCheck from "./pages/HealthCheck";

export default function App() {
    return (
        <BrowserRouter>
            <Routes>
                {/* Redirect root to student dashboard temporarily for dev */}
                <Route path="/" element={<Navigate to="/student" replace />} />
                
                <Route element={<Layout />}>
                    <Route path="/student" element={<StudentDashboard />} />
                    <Route path="/advisor" element={<AdvisorDashboard />} />
                    <Route path="/coordinator" element={<CoordinatorDashboard />} />
                    {/* Placeholder routes for the other pages */}
                    <Route path="/student/courses" element={<div className="state">Course Offerings (WIP)</div>} />
                    <Route path="/student/overrides" element={<div className="state">Override Requests (WIP)</div>} />
                    <Route path="/student/history" element={<div className="state">Academic History (WIP)</div>} />
                </Route>
                
                <Route path="/health" element={<HealthCheck />} />
            </Routes>
        </BrowserRouter>
    );
}