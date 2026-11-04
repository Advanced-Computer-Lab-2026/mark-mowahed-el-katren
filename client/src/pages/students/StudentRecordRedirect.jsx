import { Navigate, useLocation, useParams } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext.jsx";
import { getStudentArea } from "./studentsShared.js";

// Keeps the old per-feature staff addresses working after they merged into the student workspace.
export default function StudentRecordRedirect({ section }) {
    const { studentId } = useParams();
    const { search } = useLocation();
    const { user } = useAuth();
    const { basePath } = getStudentArea(user.permissionRole);
    const target = studentId ? `${basePath}/${studentId}/${section}` : basePath;
    return <Navigate to={`${target}${search}`} replace />;
}
