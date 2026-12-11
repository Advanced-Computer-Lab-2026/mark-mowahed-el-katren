import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { LoadingState } from "./components/ui";
import Layout from "./components/Layout";
import { useAuth } from "./auth/AuthContext.jsx";
import { getRoleHome } from "./auth/roleHome.js";
import { ProtectedRoute, PublicOnlyRoute } from "./auth/ProtectedRoute.jsx";
const StudentDashboard = lazy(() => import("./pages/StudentDashboard"));
const AdvisorDashboard = lazy(() => import("./pages/AdvisorDashboard"));
const CoordinatorDashboard = lazy(() => import("./pages/CoordinatorDashboard"));
const AdministratorDashboard = lazy(() => import("./pages/admin/AdministratorDashboard.jsx"));
const ScheduleGroupDetailPage = lazy(() => import("./pages/scheduleGroups/ScheduleGroupDetailPage.jsx"));
const ScheduleGroupEditorPage = lazy(() => import("./pages/scheduleGroups/ScheduleGroupEditorPage.jsx"));
const ScheduleGroupListPage = lazy(() => import("./pages/scheduleGroups/ScheduleGroupListPage.jsx"));
const HealthCheck = lazy(() => import("./pages/HealthCheck"));
import { NotFoundPage } from "./pages/RouteStatusPages.jsx";
import { InboxRedirect, SentRedirect } from "./pages/messages/mailboxRedirects.jsx";
import { COMPOSE_ROLES, REPORT_REVIEW_ROLES } from "./pages/messages/messagesShared.js";
const LoginPage = lazy(() => import("./pages/LoginPage.jsx"));
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage.jsx"));
const ProfilePage = lazy(() => import("./pages/ProfilePage.jsx"));
const SchedulingPreferencesPage = lazy(() => import("./pages/SchedulingPreferencesPage.jsx"));
const WalletPage = lazy(() => import("./pages/WalletPage.jsx"));
const AcademicTermsPage = lazy(() => import("./pages/admin/AcademicTermsPage.jsx"));
const CourseDetailPage = lazy(() => import("./pages/admin/CourseDetailPage.jsx"));
const CourseEditorPage = lazy(() => import("./pages/admin/CourseEditorPage.jsx"));
const OfferingDetailPage = lazy(() => import("./pages/admin/OfferingDetailPage.jsx"));
const OfferingEditorPage = lazy(() => import("./pages/admin/OfferingEditorPage.jsx"));
const TermEditorPage = lazy(() => import("./pages/admin/TermEditorPage.jsx"));
const CourseCatalogPage = lazy(() => import("./pages/admin/CourseCatalogPage.jsx"));
const CourseCsvImportPage = lazy(() => import("./pages/admin/CourseCsvImportPage.jsx"));
const CourseOfferingsPage = lazy(() => import("./pages/admin/CourseOfferingsPage.jsx"));
const AcademicHistoryPage = lazy(() => import("./pages/AcademicHistoryPage.jsx"));
const ManageAdvisorsPage = lazy(() => import("./pages/advisors/ManageAdvisorsPage.jsx"));
const MessageComposePage = lazy(() => import("./pages/messages/MessageComposePage.jsx"));
const MessageDetailPage = lazy(() => import("./pages/messages/MessageDetailPage.jsx"));
const ConversationsPage = lazy(() => import("./pages/messages/ConversationsPage.jsx"));
const ConversationThread = lazy(() => import("./pages/messages/ConversationThread.jsx"));
const ReportsPage = lazy(() => import("./pages/messages/ReportsPage.jsx"));
const InboxPage = lazy(() => import("./pages/messages/InboxPage.jsx"));
const MailboxLayout = lazy(() => import("./pages/messages/MailboxLayout.jsx"));
const SentPage = lazy(() => import("./pages/messages/SentPage.jsx"));
const AssignAdvisorsPage = lazy(() => import("./pages/advisors/AssignAdvisorsPage.jsx"));
const StudentListPage = lazy(() => import("./pages/students/StudentListPage.jsx"));
const StudentWorkspace = lazy(() => import("./pages/students/StudentWorkspace.jsx"));
const StudentOverviewSection = lazy(() => import("./pages/students/StudentOverviewSection.jsx"));
const StudentScheduleSection = lazy(() => import("./pages/students/StudentScheduleSection.jsx"));
const StudentHistorySection = lazy(() => import("./pages/students/StudentHistorySection.jsx"));
const StudentPreferencesSection = lazy(() => import("./pages/students/StudentPreferencesSection.jsx"));
const StudentRecordRedirect = lazy(() => import("./pages/students/StudentRecordRedirect.jsx"));
const DraftEditorPage = lazy(() => import("./pages/advisingDrafts/DraftEditorPage.jsx"));
const AdvisorExtraHoursRedirect = lazy(() => import("./pages/students/AdvisorExtraHoursRedirect.jsx"));
const StudentExtraHoursSection = lazy(() => import("./pages/students/StudentExtraHoursSection.jsx"));
const ExtraHoursRequestsPage = lazy(() => import("./pages/extraHours/ExtraHoursRequestsPage.jsx"));
const AdvisorHandoverPage = lazy(() => import("./pages/advisors/AdvisorHandoverPage.jsx"));
const StudentExtraHoursPage = lazy(() => import("./pages/extraHours/StudentExtraHoursPage.jsx"));
const ExtraHoursFinancialsPage = lazy(() => import("./pages/extraHours/ExtraHoursFinancialsPage.jsx"));
const ExtraHoursFinancialDetailPage = lazy(() => import("./pages/extraHours/ExtraHoursFinancialDetailPage.jsx"));
const ExtraHoursCheckoutPage = lazy(() => import("./pages/extraHours/ExtraHoursCheckoutPage.jsx"));
const StudentFinancialDocumentPage = lazy(() => import("./pages/extraHours/StudentFinancialDocumentPage.jsx"));
const ScheduleActivityPage = lazy(() => import("./pages/scheduleActivity/ScheduleActivityPage.jsx"));
const StudentScheduleActivitySection = lazy(() => import("./pages/students/StudentScheduleActivitySection.jsx"));
const MySlotChangesPage = lazy(() => import("./pages/MySlotChangesPage.jsx"));
const SlotChangeRequestsPage = lazy(() => import("./pages/SlotChangeRequestsPage.jsx"));
const SlotChangeDetailPage = lazy(() => import("./pages/SlotChangeDetailPage.jsx"));
const StudentMandatoryCoursesSection = lazy(() => import("./pages/students/StudentMandatoryCoursesSection.jsx"));
const RemovalRequestsPage = lazy(() => import("./pages/mandatoryRemovals/RemovalRequestsPage.jsx"));
const RemovalRequestDetailPage = lazy(() => import("./pages/mandatoryRemovals/RemovalRequestDetailPage.jsx"));
const GraduationPlanListPage = lazy(() => import("./pages/graduationPlans/GraduationPlanListPage.jsx"));
const GraduationPlanDetailPage = lazy(() => import("./pages/graduationPlans/GraduationPlanDetailPage.jsx"));
const GraduationPlanEditorPage = lazy(() => import("./pages/graduationPlans/GraduationPlanEditorPage.jsx"));
const MyGraduationPlanPage = lazy(() => import("./pages/graduationPlans/MyGraduationPlanPage.jsx"));
const StudentGraduationPlanSection = lazy(() => import("./pages/graduationPlans/StudentGraduationPlanSection.jsx"));
const ExitExamRequestsPage = lazy(() => import("./pages/graduationPlans/ExitExamRequestsPage.jsx"));
const CarpoolsPage = lazy(() => import("./pages/carpools/CarpoolsPage.jsx"));
const CarpoolJourneysPage = lazy(() => import("./pages/carpools/MyJourneysPage.jsx"));
const CarpoolDrivePage = lazy(() => import("./pages/carpools/DrivePage.jsx"));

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

// Pages load on demand (2026-11-27), so signing in no longer downloads every role's screens.
// Layout shows its own fallback inside the content area; this one covers the sign-in pages.
export default function App() {
    return (
        <Suspense fallback={<LoadingState label="Loading page..." />}>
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
                        <Route path="/messages/conversations" element={<ConversationsPage />} />
                        <Route path="/messages/conversations/:conversationId" element={<ConversationThread />} />
                        <Route element={<ProtectedRoute allowedRoles={REPORT_REVIEW_ROLES} />}>
                            <Route path="/messages/reports" element={<ReportsPage />} />
                        </Route>
                    </Route>
                    <Route path="/messages/sent/:messageId" element={<MessageDetailPage />} />
                    <Route element={<ProtectedRoute allowedRoles={COMPOSE_ROLES} />}>
                        <Route path="/messages/new" element={<MessageComposePage />} />
                    </Route>

                    <Route element={<ProtectedRoute allowedRoles={["normal_student", "advising_student"]} />}>
                        <Route path="/student" element={<StudentDashboard />} />
                        {/* Carpooling (Member 8): both student roles, so it stays outside the advising-only block. */}
                        <Route path="/student/carpool" element={<CarpoolsPage />} />
                        <Route path="/student/carpool/journeys" element={<CarpoolJourneysPage />} />
                        <Route path="/student/carpool/drive" element={<CarpoolDrivePage />} />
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
                        <Route path="/advisor/extra-hours" element={<ExtraHoursRequestsPage />} />
                        <Route path="/advisor/extra-hours/new" element={<AdvisorExtraHoursRedirect createMode />} />
                        <Route path="/advisor/extra-hours/:requestId" element={<AdvisorExtraHoursRedirect />} />
                        <Route path="/advisor/students" element={<StudentListPage />} />
                        <Route path="/advisor/students/:studentId/handover" element={<AdvisorHandoverPage />} />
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
        </Suspense>
    );
}
