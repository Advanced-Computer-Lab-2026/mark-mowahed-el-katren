import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ThemeToggle } from "./theme/ThemeContext.jsx";
import Layout from "./components/Layout";
import { useAuth } from "./auth/AuthContext.jsx";
import { getRoleHome } from "./auth/roleHome.js";
import { ProtectedRoute, PublicOnlyRoute } from "./auth/ProtectedRoute.jsx";
import StudentDashboard from "./pages/StudentDashboard";
import AdvisorDashboard from "./pages/AdvisorDashboard";
import CoordinatorDashboard from "./pages/CoordinatorDashboard";
import ScheduleGroupsPage from "./pages/ScheduleGroupsPage.jsx";
import HealthCheck from "./pages/HealthCheck";
import LoginPage from "./pages/LoginPage.jsx";
import ForgotPasswordPage from "./pages/ForgotPasswordPage.jsx";
import ProfilePage from "./pages/ProfilePage.jsx";
import SchedulingPreferencesPage from "./pages/SchedulingPreferencesPage.jsx";
import WalletPage from "./pages/WalletPage.jsx";
import AcademicTermsPage from "./pages/AcademicTermsPage.jsx";
import CourseCatalogPage from "./pages/CourseCatalogPage.jsx";
import CourseCsvImportPage from "./pages/CourseCsvImportPage.jsx";
import CourseOfferingsPage from "./pages/CourseOfferingsPage.jsx";
import NotificationsPage from "./pages/NotificationsPage.jsx";
import StaffPreferencesPage from "./pages/StaffPreferencesPage.jsx";
import StaffStudentSchedulePage from "./pages/StaffStudentSchedulePage.jsx";
import AcademicHistoryPage from "./pages/AcademicHistoryPage.jsx";
import StaffAcademicHistoryPage from "./pages/StaffAcademicHistoryPage.jsx";
import ManageAdvisorsPage from "./pages/ManageAdvisorsPage.jsx";
import AssignAdvisorsPage from "./pages/AssignAdvisorsPage.jsx";
import MyAdvisorPage from "./pages/MyAdvisorPage.jsx";
import StudentDirectoryPage from "./pages/StudentDirectoryPage.jsx";
import StudentDetailsPage from "./pages/StudentDetailsPage.jsx";
import AdvisingStudentsPage from "./pages/AdvisingStudentsPage.jsx";
import AdvisingStudentDetailPage from "./pages/AdvisingStudentDetailPage.jsx";
import ExtraHoursRequestsPage from "./pages/ExtraHoursRequestsPage.jsx";
import StudentExtraHoursPage from "./pages/StudentExtraHoursPage.jsx";
import ExtraHoursFinancialsPage from "./pages/ExtraHoursFinancialsPage.jsx";

function HomeRedirect() {
    const { user } = useAuth();
    return <Navigate to={getRoleHome(user?.permissionRole)} replace />;
}

export default function App() {
    const location = useLocation();
    return (
        <>
        {["/login", "/forgot-password", "/health"].includes(location.pathname) && <div className="public-theme-control"><ThemeToggle /></div>}
        <Routes>
            <Route element={<PublicOnlyRoute />}>
                <Route path="/login" element={<LoginPage />} />
            </Route>
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/health" element={<HealthCheck />} />

            <Route element={<ProtectedRoute />}>
                <Route element={<Layout />}>
                    <Route path="/" element={<HomeRedirect />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="/notifications" element={<NotificationsPage />} />

                    <Route element={<ProtectedRoute allowedRoles={["normal_student", "advising_student"]} />}>
                        <Route path="/student" element={<StudentDashboard />} />
                        <Route element={<ProtectedRoute allowedRoles={["advising_student"]} />}>
                            <Route path="/student/preferences" element={<SchedulingPreferencesPage />} />
                            <Route path="/student/wallet" element={<WalletPage />} />
                            <Route path="/student/advisor" element={<MyAdvisorPage />} />
                            <Route path="/student/history" element={<AcademicHistoryPage />} />
                            <Route path="/student/extra-hours" element={<StudentExtraHoursPage />} />
                            <Route path="/student/extra-hours/:requestId" element={<StudentExtraHoursPage />} />
                        </Route>
                        <Route path="/student/courses" element={<div className="state">Course offerings are being prepared.</div>} />
                        <Route path="/student/overrides" element={<div className="state">Override requests are available from your schedule.</div>} />
                    </Route>

                    <Route element={<ProtectedRoute allowedRoles={["advisor"]} />}>
                        <Route path="/advisor" element={<AdvisorDashboard />} />
                        <Route path="/advisor/students" element={<AdvisingStudentsPage />} />
                        <Route path="/advisor/students/:id" element={<AdvisingStudentDetailPage />} />
                        <Route path="/advisor/extra-hours" element={<ExtraHoursRequestsPage />} />
                        <Route path="/advisor/extra-hours/new" element={<ExtraHoursRequestsPage createMode />} />
                        <Route path="/advisor/extra-hours/:requestId" element={<ExtraHoursRequestsPage />} />
                    </Route>

                    <Route element={<ProtectedRoute allowedRoles={["coordinator"]} />}>
                        <Route path="/coordinator" element={<CoordinatorDashboard />} />
                        <Route path="/coordinator/advisors" element={<ManageAdvisorsPage />} />
                        <Route path="/coordinator/advisor-assignments" element={<AssignAdvisorsPage />} />
                        <Route path="/coordinator/schedule-groups" element={<ScheduleGroupsPage />} />
                        <Route path="/coordinator/extra-hours" element={<ExtraHoursRequestsPage />} />
                        <Route path="/coordinator/extra-hours/:requestId" element={<ExtraHoursRequestsPage />} />
                    </Route>

                    <Route element={<ProtectedRoute allowedRoles={["coordinator", "administrator"]} />}>
                        <Route path="/staff/extra-hours-financials" element={<ExtraHoursFinancialsPage />} />
                        <Route path="/staff/students" element={<StudentDirectoryPage />} />
                        <Route path="/staff/students/:studentId" element={<StudentDetailsPage />} />
                    </Route>

                    <Route element={<ProtectedRoute allowedRoles={["administrator"]} />}>
                        <Route path="/admin/terms" element={<AcademicTermsPage />} />
                        <Route path="/admin/courses" element={<CourseCatalogPage />} />
                        <Route path="/admin/courses/import" element={<CourseCsvImportPage />} />
                        <Route path="/admin/offerings" element={<CourseOfferingsPage />} />
                    </Route>

                    <Route element={<ProtectedRoute allowedRoles={["advisor", "coordinator", "administrator"]} />}>
                        <Route path="/staff/student-preferences" element={<StaffPreferencesPage />} />
                        <Route path="/staff/student-preferences/:studentId" element={<StaffPreferencesPage />} />
                        <Route path="/staff/student-schedules" element={<StaffStudentSchedulePage />} />
                        <Route path="/staff/student-schedules/:studentId" element={<StaffStudentSchedulePage />} />
                        <Route path="/staff/academic-history" element={<StaffAcademicHistoryPage />} />
                        <Route path="/staff/academic-history/:studentId" element={<StaffAcademicHistoryPage />} />
                    </Route>
                </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </>
    );
}
