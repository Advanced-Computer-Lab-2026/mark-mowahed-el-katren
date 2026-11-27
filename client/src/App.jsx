import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import { useAuth } from "./auth/AuthContext.jsx";
import { getRoleHome } from "./auth/roleHome.js";
import { ProtectedRoute, PublicOnlyRoute } from "./auth/ProtectedRoute.jsx";
import StudentDashboard from "./pages/StudentDashboard";
import AdvisorDashboard from "./pages/AdvisorDashboard";
import CoordinatorDashboard from "./pages/CoordinatorDashboard";
import AdministratorDashboard from "./pages/admin/AdministratorDashboard.jsx";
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
import AcademicTermsPage from "./pages/admin/AcademicTermsPage.jsx";
import CourseDetailPage from "./pages/admin/CourseDetailPage.jsx";
import CourseEditorPage from "./pages/admin/CourseEditorPage.jsx";
import OfferingDetailPage from "./pages/admin/OfferingDetailPage.jsx";
import OfferingEditorPage from "./pages/admin/OfferingEditorPage.jsx";
import TermEditorPage from "./pages/admin/TermEditorPage.jsx";
import CourseCatalogPage from "./pages/admin/CourseCatalogPage.jsx";
import CourseCsvImportPage from "./pages/admin/CourseCsvImportPage.jsx";
import CourseOfferingsPage from "./pages/admin/CourseOfferingsPage.jsx";
import AcademicHistoryPage from "./pages/AcademicHistoryPage.jsx";
import ManageAdvisorsPage from "./pages/advisors/ManageAdvisorsPage.jsx";
import MessageComposePage from "./pages/messages/MessageComposePage.jsx";
import MessageDetailPage from "./pages/messages/MessageDetailPage.jsx";
import InboxPage from "./pages/messages/InboxPage.jsx";
import MailboxLayout from "./pages/messages/MailboxLayout.jsx";
import SentPage from "./pages/messages/SentPage.jsx";
import { InboxRedirect, SentRedirect } from "./pages/messages/mailboxRedirects.jsx";
import { COMPOSE_ROLES } from "./pages/messages/messagesShared.js";
import AssignAdvisorsPage from "./pages/advisors/AssignAdvisorsPage.jsx";
import StudentListPage from "./pages/students/StudentListPage.jsx";
import StudentWorkspace from "./pages/students/StudentWorkspace.jsx";
import StudentOverviewSection from "./pages/students/StudentOverviewSection.jsx";
import StudentScheduleSection from "./pages/students/StudentScheduleSection.jsx";
import StudentHistorySection from "./pages/students/StudentHistorySection.jsx";
import StudentPreferencesSection from "./pages/students/StudentPreferencesSection.jsx";
import StudentRecordRedirect from "./pages/students/StudentRecordRedirect.jsx";
import DraftEditorPage from "./pages/advisingDrafts/DraftEditorPage.jsx";
import AdvisorExtraHoursRedirect from "./pages/students/AdvisorExtraHoursRedirect.jsx";
import StudentExtraHoursSection from "./pages/students/StudentExtraHoursSection.jsx";
import ExtraHoursRequestsPage from "./pages/extraHours/ExtraHoursRequestsPage.jsx";
import StudentExtraHoursPage from "./pages/extraHours/StudentExtraHoursPage.jsx";
import ExtraHoursFinancialsPage from "./pages/extraHours/ExtraHoursFinancialsPage.jsx";
import ExtraHoursFinancialDetailPage from "./pages/extraHours/ExtraHoursFinancialDetailPage.jsx";
import ExtraHoursCheckoutPage from "./pages/extraHours/ExtraHoursCheckoutPage.jsx";
import StudentFinancialDocumentPage from "./pages/extraHours/StudentFinancialDocumentPage.jsx";
import ScheduleActivityPage from "./pages/scheduleActivity/ScheduleActivityPage.jsx";
import StudentScheduleActivitySection from "./pages/students/StudentScheduleActivitySection.jsx";
import MySlotChangesPage from "./pages/MySlotChangesPage.jsx";
import SlotChangeRequestsPage from "./pages/SlotChangeRequestsPage.jsx";
import SlotChangeDetailPage from "./pages/SlotChangeDetailPage.jsx";
import StudentMandatoryCoursesSection from "./pages/students/StudentMandatoryCoursesSection.jsx";
import RemovalRequestsPage from "./pages/mandatoryRemovals/RemovalRequestsPage.jsx";
import RemovalRequestDetailPage from "./pages/mandatoryRemovals/RemovalRequestDetailPage.jsx";
import GraduationPlanListPage from "./pages/graduationPlans/GraduationPlanListPage.jsx";
import GraduationPlanDetailPage from "./pages/graduationPlans/GraduationPlanDetailPage.jsx";
import GraduationPlanEditorPage from "./pages/graduationPlans/GraduationPlanEditorPage.jsx";
import MyGraduationPlanPage from "./pages/graduationPlans/MyGraduationPlanPage.jsx";
import StudentGraduationPlanSection from "./pages/graduationPlans/StudentGraduationPlanSection.jsx";
import ExitExamRequestsPage from "./pages/graduationPlans/ExitExamRequestsPage.jsx";

const studentSections = (
    <>
        <Route index element={<StudentOverviewSection />} />
        <Route path="schedule" element={<StudentScheduleSection />} />
        <Route path="history" element={<StudentHistorySection />} />
        <Route path="preferences" element={<StudentPreferencesSection />} />
        <Route path="mandatory-courses" element={<StudentMandatoryCoursesSection />} />
        <Route path="mandatory-courses/:requestId" element={<StudentMandatoryCoursesSection />} />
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
                    <Route path="/notifications" element={<InboxRedirect />} />
                    <Route path="/messages" element={<InboxRedirect />} />
                    <Route element={<MailboxLayout />}>
                        <Route path="/messages/inbox" element={<InboxPage />} />
                        <Route path="/messages/inbox/:notificationId" element={<InboxPage />} />
                        <Route path="/messages/sent" element={<SentPage />} />
                    </Route>
                    <Route path="/messages/sent/:messageId" element={<MessageDetailPage />} />
                    <Route element={<ProtectedRoute allowedRoles={COMPOSE_ROLES} />}>
                        <Route path="/messages/new" element={<MessageComposePage />} />
                    </Route>

                    <Route element={<ProtectedRoute allowedRoles={["normal_student", "advising_student"]} />}>
                        <Route path="/student" element={<StudentDashboard />} />
                        <Route element={<ProtectedRoute allowedRoles={["advising_student"]} />}>
                            <Route path="/student/preferences" element={<SchedulingPreferencesPage />} />
                            <Route path="/student/wallet" element={<WalletPage />} />
                            <Route path="/student/advisor" element={<Navigate to="/student" replace />} />
                            <Route path="/student/history" element={<AcademicHistoryPage />} />
                            <Route path="/student/extra-hours" element={<StudentExtraHoursPage />} />
                            <Route path="/student/extra-hours/history" element={<StudentExtraHoursPage history />} />
                            <Route path="/student/extra-hours/history/:recordId" element={<StudentFinancialDocumentPage />} />
                            <Route path="/student/extra-hours/:requestId" element={<StudentExtraHoursPage />} />
                            <Route path="/student/extra-hours/:requestId/payment/:paymentId" element={<ExtraHoursCheckoutPage />} />
                            <Route path="/student/slot-changes" element={<MySlotChangesPage />} />
                            <Route path="/student/graduation-plan" element={<MyGraduationPlanPage />} />
                        </Route>
                        <Route path="/student/courses" element={<Navigate to="/student" replace />} />
                        <Route path="/student/overrides" element={<Navigate to="/student" replace />} />
                    </Route>

                    <Route element={<ProtectedRoute allowedRoles={["advisor"]} />}>
                        <Route path="/advisor" element={<AdvisorDashboard />} />
                        <Route path="/advisor/extra-hours" element={<AdvisorExtraHoursRedirect />} />
                        <Route path="/advisor/extra-hours/new" element={<AdvisorExtraHoursRedirect createMode />} />
                        <Route path="/advisor/extra-hours/:requestId" element={<AdvisorExtraHoursRedirect />} />
                        <Route path="/advisor/students" element={<StudentListPage />} />
                        <Route path="/advisor/students/:studentId" element={<StudentWorkspace />}>{studentSections}
                            <Route path="extra-hours" element={<StudentExtraHoursSection />} />
                            <Route path="extra-hours/new" element={<StudentExtraHoursSection createMode />} />
                            <Route path="extra-hours/:requestId" element={<StudentExtraHoursSection />} />
                            <Route path="graduation-plan" element={<StudentGraduationPlanSection />} />
                        </Route>
                        <Route path="/advisor/students/:studentId/schedule/drafts/:scheduleId" element={<DraftEditorPage />} />
                        <Route path="/advisor/graduation-plans" element={<GraduationPlanListPage />} />
                        <Route path="/advisor/graduation-plans/new" element={<GraduationPlanEditorPage />} />
                        <Route path="/advisor/graduation-plans/:planId" element={<GraduationPlanDetailPage />} />
                        <Route path="/advisor/graduation-plans/:planId/edit" element={<GraduationPlanEditorPage />} />
                    </Route>

                    <Route element={<ProtectedRoute allowedRoles={["coordinator"]} />}>
                        <Route path="/coordinator" element={<CoordinatorDashboard />} />
                        <Route path="/coordinator/extra-hours" element={<ExtraHoursRequestsPage />} />
                        <Route path="/coordinator/extra-hours/:requestId" element={<ExtraHoursRequestsPage />} />
                        <Route path="/coordinator/removal-requests" element={<RemovalRequestsPage />} />
                        <Route path="/coordinator/removal-requests/:requestId" element={<RemovalRequestDetailPage />} />
                        <Route path="/coordinator/advisors" element={<ManageAdvisorsPage />} />
                        <Route path="/coordinator/messages" element={<SentRedirect />} />
                        <Route path="/coordinator/messages/new" element={<Navigate to="/messages/new" replace />} />
                        <Route path="/coordinator/messages/:messageId" element={<SentRedirect />} />
                        <Route path="/coordinator/advisor-assignments" element={<AssignAdvisorsPage />} />
                        <Route path="/coordinator/schedule-groups" element={<ScheduleGroupListPage />} />
                        <Route path="/coordinator/schedule-groups/new" element={<ScheduleGroupEditorPage />} />
                        <Route path="/coordinator/schedule-groups/:groupId" element={<ScheduleGroupDetailPage />} />
                        <Route path="/coordinator/schedule-groups/:groupId/edit" element={<ScheduleGroupEditorPage />} />
                        <Route path="/staff/students/:studentId/schedule/drafts/:scheduleId" element={<DraftEditorPage />} />
                        <Route path="/coordinator/graduation-plans" element={<GraduationPlanListPage />} />
                        <Route path="/coordinator/graduation-plans/exit-exams" element={<ExitExamRequestsPage />} />
                        <Route path="/coordinator/graduation-plans/exit-exams/:requestId" element={<ExitExamRequestsPage />} />
                        <Route path="/coordinator/graduation-plans/:planId" element={<GraduationPlanDetailPage />} />
                    </Route>

                    <Route element={<ProtectedRoute allowedRoles={["coordinator", "administrator"]} />}>
                        <Route path="/staff/schedule-activity" element={<ScheduleActivityPage />} />
                        <Route path="/staff/extra-hours-financials" element={<ExtraHoursFinancialsPage />} />
                        <Route path="/staff/extra-hours-financials/:recordId" element={<ExtraHoursFinancialDetailPage />} />
                        <Route path="/staff/students" element={<StudentListPage />} />
                        <Route path="/staff/students/:studentId" element={<StudentWorkspace />}>{studentSections}
                            <Route path="activity" element={<StudentScheduleActivitySection />} />
                            <Route path="extra-hours" element={<StudentExtraHoursSection />} />
                            <Route path="extra-hours/:requestId" element={<StudentExtraHoursSection />} />
                        </Route>
                    </Route>

                    <Route element={<ProtectedRoute allowedRoles={["administrator"]} />}>
                        <Route path="/admin" element={<AdministratorDashboard />} />
                        <Route path="/admin/terms" element={<AcademicTermsPage />} />
                        <Route path="/admin/terms/new" element={<TermEditorPage />} />
                        <Route path="/admin/terms/:termId/edit" element={<TermEditorPage />} />
                        <Route path="/admin/courses" element={<CourseCatalogPage />} />
                        <Route path="/admin/courses/import" element={<CourseCsvImportPage />} />
                        <Route path="/admin/courses/new" element={<CourseEditorPage />} />
                        <Route path="/admin/courses/:courseId" element={<CourseDetailPage />} />
                        <Route path="/admin/courses/:courseId/edit" element={<CourseEditorPage />} />
                        <Route path="/admin/offerings" element={<CourseOfferingsPage />} />
                        <Route path="/admin/offerings/new" element={<OfferingEditorPage />} />
                        <Route path="/admin/offerings/:offeringId" element={<OfferingDetailPage />} />
                        <Route path="/admin/offerings/:offeringId/edit" element={<OfferingEditorPage />} />
                    </Route>

                    <Route element={<ProtectedRoute allowedRoles={["advisor", "coordinator"]} />}>
                        <Route path="/staff/slot-changes" element={<SlotChangeRequestsPage />} />
                        <Route path="/staff/slot-changes/:id" element={<SlotChangeDetailPage />} />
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
