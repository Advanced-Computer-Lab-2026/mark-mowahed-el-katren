import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import { useAuth } from "./auth/AuthContext.jsx";
import { getRoleHome } from "./auth/roleHome.js";
import { ProtectedRoute, PublicOnlyRoute } from "./auth/ProtectedRoute.jsx";
import StudentDashboard from "./pages/StudentDashboard";
import AdvisorDashboard from "./pages/AdvisorDashboard";
import CoordinatorDashboard from "./pages/CoordinatorDashboard";
import ScheduleGroupDetailPage from "./pages/scheduleGroups/ScheduleGroupDetailPage.jsx";
import ScheduleGroupEditorPage from "./pages/scheduleGroups/ScheduleGroupEditorPage.jsx";
import ScheduleGroupListPage from "./pages/scheduleGroups/ScheduleGroupListPage.jsx";
import HealthCheck from "./pages/HealthCheck";
import { NotFoundPage } from "./pages/RouteStatusPages.jsx";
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
import AcademicHistoryPage from "./pages/AcademicHistoryPage.jsx";
import ManageAdvisorsPage from "./pages/ManageAdvisorsPage.jsx";
import AssignAdvisorsPage from "./pages/AssignAdvisorsPage.jsx";
import MyAdvisorPage from "./pages/MyAdvisorPage.jsx";
import StudentListPage from "./pages/students/StudentListPage.jsx";
import StudentWorkspace from "./pages/students/StudentWorkspace.jsx";
import StudentOverviewSection from "./pages/students/StudentOverviewSection.jsx";
import StudentScheduleSection from "./pages/students/StudentScheduleSection.jsx";
import StudentHistorySection from "./pages/students/StudentHistorySection.jsx";
import StudentPreferencesSection from "./pages/students/StudentPreferencesSection.jsx";
import StudentRecordRedirect from "./pages/students/StudentRecordRedirect.jsx";

const studentSections = (
    <>
        <Route index element={<StudentOverviewSection />} />
        <Route path="schedule" element={<StudentScheduleSection />} />
        <Route path="history" element={<StudentHistorySection />} />
        <Route path="preferences" element={<StudentPreferencesSection />} />
    </>
);

function HomeRedirect() {
    const { user } = useAuth();
    return <Navigate to={getRoleHome(user?.permissionRole)} replace />;
}

export default function App() {
    return (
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
                        </Route>
                        <Route path="/student/courses" element={<Navigate to="/student" replace />} />
                        <Route path="/student/overrides" element={<Navigate to="/student" replace />} />
                    </Route>

                    <Route element={<ProtectedRoute allowedRoles={["advisor"]} />}>
                        <Route path="/advisor" element={<AdvisorDashboard />} />
                        <Route path="/advisor/students" element={<StudentListPage />} />
                        <Route path="/advisor/students/:studentId" element={<StudentWorkspace />}>{studentSections}</Route>
                    </Route>

                    <Route element={<ProtectedRoute allowedRoles={["coordinator"]} />}>
                        <Route path="/coordinator" element={<CoordinatorDashboard />} />
                        <Route path="/coordinator/advisors" element={<ManageAdvisorsPage />} />
                        <Route path="/coordinator/advisor-assignments" element={<AssignAdvisorsPage />} />
                        <Route path="/coordinator/schedule-groups" element={<ScheduleGroupListPage />} />
                        <Route path="/coordinator/schedule-groups/new" element={<ScheduleGroupEditorPage />} />
                        <Route path="/coordinator/schedule-groups/:groupId" element={<ScheduleGroupDetailPage />} />
                        <Route path="/coordinator/schedule-groups/:groupId/edit" element={<ScheduleGroupEditorPage />} />
                    </Route>

                    <Route element={<ProtectedRoute allowedRoles={["coordinator", "administrator"]} />}>
                        <Route path="/staff/students" element={<StudentListPage />} />
                        <Route path="/staff/students/:studentId" element={<StudentWorkspace />}>{studentSections}</Route>
                    </Route>

                    <Route element={<ProtectedRoute allowedRoles={["administrator"]} />}>
                        <Route path="/admin/terms" element={<AcademicTermsPage />} />
                        <Route path="/admin/courses" element={<CourseCatalogPage />} />
                        <Route path="/admin/courses/import" element={<CourseCsvImportPage />} />
                        <Route path="/admin/offerings" element={<CourseOfferingsPage />} />
                    </Route>

                    <Route element={<ProtectedRoute allowedRoles={["advisor", "coordinator", "administrator"]} />}>
                        <Route path="/staff/student-preferences" element={<StudentRecordRedirect />} />
                        <Route path="/staff/student-preferences/:studentId" element={<StudentRecordRedirect section="preferences" />} />
                        <Route path="/staff/student-schedules" element={<StudentRecordRedirect />} />
                        <Route path="/staff/student-schedules/:studentId" element={<StudentRecordRedirect section="schedule" />} />
                        <Route path="/staff/academic-history" element={<StudentRecordRedirect />} />
                        <Route path="/staff/academic-history/:studentId" element={<StudentRecordRedirect section="history" />} />
                    </Route>

                    <Route path="*" element={<NotFoundPage />} />
                </Route>
            </Route>
        </Routes>
    );
}
