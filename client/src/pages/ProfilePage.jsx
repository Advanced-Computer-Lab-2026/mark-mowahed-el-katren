import { BookOpenCheck, CalendarClock, GraduationCap, IdCard, Mail, RefreshCw, ShieldCheck, UserRound } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import "./ProfilePage.css";

const roleLabels = {
    normal_student: "Normal student",
    advising_student: "Advising student",
    advisor: "Advisor",
    coordinator: "Coordinator",
    administrator: "Administrator",
};

function formatDate(value) {
    if (!value) return "Not available";
    return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function ProfileField({ icon: Icon, label, value, wide = false }) {
    return (
        <div className={`profile-field ${wide ? "profile-field-wide" : ""}`}>
            <span className="profile-field-icon"><Icon size={18} /></span>
            <div><span>{label}</span><strong>{value || "Not assigned"}</strong></div>
        </div>
    );
}

export default function ProfilePage() {
    const { user, refreshProfile } = useAuth();
    const [refreshing, setRefreshing] = useState(false);
    const [refreshError, setRefreshError] = useState("");
    const isStudent = user?.role === "student";
    const initials = user?.fullName?.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();

    async function handleRefresh() {
        setRefreshing(true);
        setRefreshError("");
        try {
            await refreshProfile();
        } catch (error) {
            setRefreshError(error.response?.data?.message || "We could not refresh your profile.");
        } finally {
            setRefreshing(false);
        }
    }

    return (
        <div className="profile-page">
            <div className="page-title-row">
                <div>
                    <span className="eyebrow">My account</span>
                    <h1>Profile</h1>
                    <p>Your official identity and academic information.</p>
                </div>
                <button className="btn" type="button" onClick={handleRefresh} disabled={refreshing}><RefreshCw size={16} /> {refreshing ? "Refreshing…" : "Refresh"}</button>
            </div>

            {refreshError && <div className="alert alert-error" role="alert">{refreshError}</div>}

            <section className="profile-hero card">
                <div className="profile-avatar">{initials}</div>
                <div className="profile-identity">
                    <div className="profile-name-row">
                        <h2>{user.fullName}</h2>
                        <span className="badge badge-accent">{roleLabels[user.permissionRole] || user.role}</span>
                    </div>
                    <p><Mail size={15} /> {user.email}</p>
                </div>
                <div className="profile-verified"><ShieldCheck size={18} /><div><strong>Active account</strong><span>Verified by GUC</span></div></div>
            </section>

            <div className="profile-columns">
                <section className="card profile-card">
                    <div className="profile-card-heading">
                        <span><UserRound size={18} /></span>
                        <div><h3>Account information</h3><p>Details linked to your university account.</p></div>
                    </div>
                    <div className="profile-field-grid">
                        <ProfileField icon={UserRound} label="Full name" value={user.fullName} />
                        <ProfileField icon={Mail} label="GUC email" value={user.email} />
                        <ProfileField icon={ShieldCheck} label="Role" value={roleLabels[user.permissionRole] || user.role} />
                        <ProfileField icon={CalendarClock} label="Last sign in" value={formatDate(user.lastLoginAt)} />
                    </div>
                </section>

                {isStudent && (
                    <section className="card profile-card">
                        <div className="profile-card-heading">
                            <span><GraduationCap size={18} /></span>
                            <div><h3>Academic information</h3><p>Your current student record and schedule state.</p></div>
                        </div>
                        <div className="profile-field-grid">
                            <ProfileField icon={IdCard} label="Student ID" value={user.studentId} />
                            <ProfileField icon={GraduationCap} label="Student type" value={user.studentType === "advising" ? "Advising student" : "Normal student"} />
                            <ProfileField icon={BookOpenCheck} label="Major" value={user.major || "Undeclared"} />
                            <ProfileField icon={CalendarClock} label="Current semester" value={`Semester ${user.currentSemester}`} />
                            <ProfileField icon={ShieldCheck} label="Academic standing" value={user.academicStanding} />
                            <ProfileField icon={CalendarClock} label="Schedule status" value={user.scheduleStatusLabel} />
                            {user.studentType !== "advising" && (
                                <ProfileField icon={UserRound} label="Lecture group" value={user.scheduleGroupNumber ? `Group ${user.scheduleGroupNumber}` : "Not assigned"} />
                            )}
                            {user.studentType === "advising" && (
                                <ProfileField icon={UserRound} label="Assigned advisor" value={user.advisor ? `${user.advisor.fullName} · ${user.advisor.email}` : "Not assigned"} wide />
                            )}
                        </div>
                    </section>
                )}

                <section className="card profile-card profile-security-card">
                    <div className="profile-card-heading">
                        <span><ShieldCheck size={18} /></span>
                        <div><h3>Security</h3><p>Keep your university account protected.</p></div>
                    </div>
                    <div className="security-row">
                        <div><strong>Password</strong><span>Reset by a single-use code sent to your GUC email.</span></div>
                        <Link className="btn" to="/forgot-password">Reset password</Link>
                    </div>
                </section>
            </div>
        </div>
    );
}
