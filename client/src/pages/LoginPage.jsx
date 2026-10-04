import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, BookOpen, CalendarDays, Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";
import { getRoleHome } from "../auth/roleHome.js";
import "./Auth.css";

const GUC_EMAIL_PATTERN = /^[^\s@]+@(student\.)?guc\.edu\.eg$/i;
const NOTICE_KEY = "auth_notice";

export default function LoginPage() {
    const { login } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [notice] = useState(() => location.state?.message || sessionStorage.getItem(NOTICE_KEY) || "");

    useEffect(() => {
        sessionStorage.removeItem(NOTICE_KEY);
    }, []);

    async function handleSubmit(event) {
        event.preventDefault();
        setError("");

        if (!GUC_EMAIL_PATTERN.test(email.trim())) {
            setError("Enter your valid GUC email address.");
            return;
        }

        setLoading(true);

        try {
            const user = await login(email, password);
            const requestedPath = location.state?.from;
            navigate(requestedPath || getRoleHome(user.permissionRole), { replace: true });
        } catch (requestError) {
            setError(requestError.response?.data?.message || "We could not sign you in. Please try again.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <main className="auth-page">
            <section className="auth-story" aria-label="GUC scheduling portal introduction">
                <div className="auth-brand">
                    <span className="auth-brand-mark"><BookOpen size={22} /></span>
                    <span>GUC Scheduling</span>
                </div>

                <div className="auth-story-content">
                    <span className="eyebrow">Academic planning, connected</span>
                    <h1>Your schedule.<br />One clear view.</h1>
                    <p>Plan courses, review your timetable, and stay aligned with your academic advisor from one secure workspace.</p>

                    <div className="auth-feature-list">
                        <div className="auth-feature">
                            <span><CalendarDays size={18} /></span>
                            <div><strong>Schedules that stay current</strong><small>See courses, sessions, rooms, and status at a glance.</small></div>
                        </div>
                        <div className="auth-feature">
                            <span><ShieldCheck size={18} /></span>
                            <div><strong>Role-aware access</strong><small>Your portal shows only the tools and information you are allowed to use.</small></div>
                        </div>
                    </div>
                </div>

                <p className="auth-story-foot">German University in Cairo · MET Faculty</p>
            </section>

            <section className="auth-panel">
                <div className="auth-form-wrap">
                    <div className="auth-mobile-brand">
                        <span className="auth-brand-mark"><BookOpen size={20} /></span>
                        <span>GUC Scheduling</span>
                    </div>

                    <div className="auth-heading">
                        <span className="auth-heading-icon"><LockKeyhole size={20} /></span>
                        <h2>Welcome back</h2>
                        <p>Sign in with the GUC account issued to you.</p>
                    </div>

                    {notice && <div className="alert alert-success" role="status">{notice}</div>}
                    {error && <div className="alert alert-error" role="alert">{error}</div>}

                    <form className="auth-form" onSubmit={handleSubmit}>
                        <div className="form-field">
                            <label htmlFor="email">GUC email</label>
                            <input
                                id="email"
                                type="email"
                                autoComplete="username"
                                placeholder="name@guc.edu.eg"
                                value={email}
                                onChange={(event) => setEmail(event.target.value)}
                                aria-describedby="login-email-hint"
                                required
                                autoFocus
                            />
                            <small className="field-hint" id="login-email-hint">Use your @guc.edu.eg or @student.guc.edu.eg account.</small>
                        </div>

                        <div className="form-field">
                            <div className="field-label-row">
                                <label htmlFor="password">Password</label>
                                <Link to="/forgot-password">Forgot password?</Link>
                            </div>
                            <div className="password-field">
                                <input
                                    id="password"
                                    type={showPassword ? "text" : "password"}
                                    autoComplete="current-password"
                                    placeholder="Enter your password"
                                    value={password}
                                    onChange={(event) => setPassword(event.target.value)}
                                    required
                                />
                                <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>
                                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                        </div>

                        <button className="btn btn-primary auth-submit" type="submit" disabled={loading}>
                            {loading ? "Signing in…" : "Sign in"}
                            {!loading && <ArrowRight size={18} />}
                        </button>
                    </form>

                    <div className="auth-security-note">
                        <ShieldCheck size={17} />
                        <span>There is no self-registration. Accounts are managed by GUC administration.</span>
                    </div>
                </div>
            </section>
        </main>
    );
}
