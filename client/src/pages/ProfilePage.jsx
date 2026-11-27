import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { getRoleLabel } from "../components/navigation.js";
import { Alert, PageHeader } from "../components/ui";
import useReturnLink from "../hooks/useReturnLink.js";
import "./ProfilePage.css";

function formatDate(value) {
    if (!value) return "Not available";
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function Fact({ label, children }) {
    return <div><dt>{label}</dt><dd>{children || "Not assigned"}</dd></div>;
}

export default function ProfilePage() {
    const returnLink = useReturnLink();
    const { user, refreshProfile } = useAuth();
    const [stale, setStale] = useState(false);
    const isStudent = user.role === "student";
    const isAdvising = user.studentType === "advising";

    // The account loaded at sign-in leaves out schedule details and can go out of date, so read it fresh here.
    useEffect(() => {
        refreshProfile().catch(() => setStale(true));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <div className="profile-page">
            <PageHeader title="My profile" back={returnLink} />
            {stale && <Alert tone="warning" onDismiss={() => setStale(false)}>We could not refresh your details, so they may be out of date.</Alert>}

            <div className="profile-sections">
                <section className="card profile-card" aria-labelledby="profile-account-heading">
                    <h2 id="profile-account-heading">Account</h2>
                    <dl className="profile-facts">
                        <Fact label="Full name">{user.fullName}</Fact>
                        <Fact label="GUC email">{user.email}</Fact>
                        <Fact label="Role">{getRoleLabel(user.permissionRole)}</Fact>
                        <Fact label="Last sign in">{formatDate(user.lastLoginAt)}</Fact>
                    </dl>
                </section>

                {isStudent && (
                    <section className="card profile-card" aria-labelledby="profile-academic-heading">
                        <h2 id="profile-academic-heading">Academic</h2>
                        <dl className="profile-facts">
                            <Fact label="Student ID">{user.studentId}</Fact>
                            <Fact label="Student type">{isAdvising ? "Advising student" : "Normal student"}</Fact>
                            <Fact label="Major">{user.major || "Undeclared"}</Fact>
                            <Fact label="Current semester">{user.currentSemester && `Semester ${user.currentSemester}`}</Fact>
                            <Fact label="Academic standing">{user.academicStanding}</Fact>
                            <Fact label="Schedule status">{user.scheduleStatusLabel}</Fact>
                            {!isAdvising && <Fact label="Schedule group">{user.scheduleGroupNumber && `Group ${user.scheduleGroupNumber}`}</Fact>}
                            {isAdvising && <Fact label="Assigned advisor">{user.advisor?.fullName && `${user.advisor.fullName} (${user.advisor.email})`}</Fact>}
                        </dl>
                    </section>
                )}

                <section className="card profile-card" aria-labelledby="profile-security-heading">
                    <h2 id="profile-security-heading">Password</h2>
                    <div className="profile-security">
                        <p className="muted">Reset it with a single-use code sent to your GUC email.</p>
                        <Link className="btn btn-outline-primary" to="/forgot-password">Reset password</Link>
                    </div>
                </section>
            </div>
        </div>
    );
}
