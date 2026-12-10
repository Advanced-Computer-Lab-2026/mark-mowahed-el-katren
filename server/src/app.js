import express from "express";
import cors from "cors";
import morgan from "morgan";

import healthRoutes from "./routes/health.routes.js";
import authRoutes from "./routes/auth.routes.js";
import termsRoutes from "./routes/terms.routes.js";
import coursesRoutes from "./routes/courses.routes.js";
import offeringsRoutes from "./routes/offerings.routes.js";
import schedulesRoutes from "./routes/schedules.routes.js";
import scheduleGroupsRoutes from "./routes/scheduleGroups.routes.js";
import overridesRoutes from "./routes/overrides.routes.js";
import advisingStudentsRoutes from "./routes/advisingStudents.routes.js";
import studentsRoutes from "./routes/students.routes.js";
import usersRoutes from "./routes/users.routes.js";
import notificationsRoutes from "./routes/notifications.routes.js";
import schedulingPreferencesRoutes from "./routes/schedulingPreferences.routes.js";
import walletRoutes from "./routes/wallet.routes.js";
import advisorsRoutes from "./routes/advisors.routes.js";
import academicHistoryRoutes from "./routes/academicHistory.routes.js";
import advisingSchedulesRoutes from "./routes/advisingSchedules.routes.js";
import extraHoursRoutes from "./routes/extraHours.routes.js";
import swapRequestsRoutes from "./routes/swapRequests.routes.js";
import calendarRoutes from "./routes/calendar.routes.js";
import pendingWorkRoutes from "./routes/pendingWork.routes.js";
import scheduleActivityRoutes from "./routes/scheduleActivity.routes.js";
import mandatoryRemovalsRoutes from "./routes/mandatoryRemovals.routes.js";
import graduationPlansRoutes from "./routes/graduationPlans.routes.js";
import exitExamRequestsRoutes from "./routes/exitExamRequests.routes.js";
import advisingMessagesRoutes from "./routes/advisingMessages.routes.js";
import carpoolRoutes from "./routes/carpool.routes.js";
import mcpRoutes from "./routes/mcp.routes.js";
import scheduleSuggestionsRoutes from "./routes/scheduleSuggestions.routes.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";

const app = express();

// --- global middleware ---
app.use(
    cors({
        origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
        credentials: true,
    })
);
app.use(express.json());
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

// --- routes ---
// New feature routers get mounted here, each under its own /api/<resource> prefix.
app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/terms", termsRoutes);
app.use("/api/courses", coursesRoutes);
app.use("/api/offerings", offeringsRoutes);
app.use("/api/schedule-groups", scheduleGroupsRoutes);
app.use("/api/schedules", schedulesRoutes);
app.use("/api/overrides", overridesRoutes);
app.use("/api/advising-students", advisingStudentsRoutes);
app.use("/api/students", studentsRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/advisors", advisorsRoutes);
app.use("/api/notifications", notificationsRoutes);
app.use("/api/preferences", schedulingPreferencesRoutes);
app.use("/api/wallet", walletRoutes);
app.use("/api/academic-history", academicHistoryRoutes);
app.use("/api/advising-schedules", advisingSchedulesRoutes);
app.use("/api/extra-hours", extraHoursRoutes);
app.use("/api/swap-requests", swapRequestsRoutes);
app.use("/api/calendar", calendarRoutes);
app.use("/api/pending-work", pendingWorkRoutes);
app.use("/api/schedule-activity", scheduleActivityRoutes);
app.use("/api/mandatory-removals", mandatoryRemovalsRoutes);
app.use("/api/graduation-plans", graduationPlansRoutes);
app.use("/api/exit-exam-requests", exitExamRequestsRoutes);
app.use("/api/messages", advisingMessagesRoutes);
app.use("/api/carpool", carpoolRoutes);
app.use("/api/mcp", mcpRoutes);
app.use("/api/schedule-suggestions", scheduleSuggestionsRoutes);

// --- error handling (must be last) ---
app.use(notFound);
app.use(errorHandler);

export default app;
