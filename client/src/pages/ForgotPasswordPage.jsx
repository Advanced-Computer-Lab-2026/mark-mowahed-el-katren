import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, ExternalLink, Eye, EyeOff, KeyRound, MailCheck, RotateCcw, ShieldCheck } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { Alert, Button } from "../components/ui";
import "./Auth.css";

const initialPasswords = { password: "", confirmPassword: "" };
const GUC_EMAIL_PATTERN = /^[^\s@]+@(student\.)?guc\.edu\.eg$/i;

export default function ForgotPasswordPage() {
    const navigate = useNavigate();
    const { clearSession } = useAuth();
    const [step, setStep] = useState("request");
    const [email, setEmail] = useState("");
    const [code, setCode] = useState("");
    const [passwords, setPasswords] = useState(initialPasswords);
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [previewUrl, setPreviewUrl] = useState(null);
    const [resendSeconds, setResendSeconds] = useState(0);

    useEffect(() => {
        if (resendSeconds <= 0) return undefined;
        const timer = window.setInterval(() => setResendSeconds((value) => Math.max(0, value - 1)), 1000);
        return () => window.clearInterval(timer);
    }, [resendSeconds]);

    async function requestCode(event) {
        event?.preventDefault();
        setError("");
        setNotice("");
        setPreviewUrl(null);

        if (!GUC_EMAIL_PATTERN.test(email.trim())) {
            setError("Enter your valid GUC email address.");
            return;
        }

        setLoading(true);
        try {
            const { data } = await axiosClient.post("/auth/forgot-password", { email });
            setNotice(data.message);
            setPreviewUrl(data.previewUrl || null);
            setStep("reset");
            setResendSeconds(60);
        } catch (requestError) {
            setError(requestError.response?.data?.message || (requestError.response ? "We could not send a reset code." : "We could not reach the server."));
        } finally {
            setLoading(false);
        }
    }

    function changeEmail() {
        setStep("request");
        setCode("");
        setPasswords(initialPasswords);
        setShowPassword(false);
        setError("");
        setNotice("");
        setPreviewUrl(null);
        setResendSeconds(0);
    }

    async function resetPassword(event) {
        event.preventDefault();
        setError("");
        if (passwords.password !== passwords.confirmPassword) {
            setError("The passwords do not match.");
            return;
        }

        setLoading(true);
        try {
            const { data } = await axiosClient.post("/auth/reset-password", {
                email,
                code,
                newPassword: passwords.password,
            });
            setStep("success");
            setNotice(data.message);
            clearSession();
        } catch (requestError) {
            setError(requestError.response?.data?.message || (requestError.response ? "We could not reset your password." : "We could not reach the server."));
        } finally {
            setLoading(false);
        }
    }

    const passwordChecks = {
        length: passwords.password.length >= 8,
        maximum: passwords.password.length <= 128,
        upper: /[A-Z]/.test(passwords.password),
        lower: /[a-z]/.test(passwords.password),
        number: /\d/.test(passwords.password),
        special: /[^A-Za-z0-9]/.test(passwords.password),
    };
    const passwordIsValid = Object.values(passwordChecks).every(Boolean);
    const passwordsMatch = passwords.confirmPassword.length > 0 && passwords.password === passwords.confirmPassword;

    return (
        <main className="auth-page auth-page-compact">
            <section className="auth-story reset-story" aria-label="Password recovery information">
                <div className="auth-brand">
                    <span className="auth-brand-mark"><KeyRound size={22} /></span>
                    <span>Account recovery</span>
                </div>
                <div className="auth-story-content">
                    <h1>Get back to your schedule.</h1>
                    <p>We will send a six-digit, single-use code to your registered GUC email. The code expires after 10 minutes.</p>
                    <div className="recovery-assurances">
                        <div><ShieldCheck size={18} /><span>Codes are securely hashed and attempt-limited</span></div>
                        <div><MailCheck size={18} /><span>Only active GUC accounts can reset passwords</span></div>
                        <div><RotateCcw size={18} /><span>Existing sessions are revoked after reset</span></div>
                    </div>
                </div>
                <p className="auth-story-foot">Need help? Contact your GUC administrator.</p>
            </section>

            <section className="auth-panel">
                <div className="auth-form-wrap">
                    {step === "request" && <Link className="auth-back" to="/login"><ArrowLeft size={17} aria-hidden="true" /> Back to sign in</Link>}
                    {step === "reset" && <button className="auth-back" type="button" onClick={changeEmail}><ArrowLeft size={17} aria-hidden="true" /> Change email</button>}

                    {step === "request" && (
                        <>
                            <div className="auth-heading">
                                <span className="auth-heading-icon"><KeyRound size={20} /></span>
                                <h2>Reset your password</h2>
                                <p>Enter the email associated with your GUC account.</p>
                            </div>
                            {error && <Alert tone="error">{error}</Alert>}
                            <form className="auth-form" onSubmit={requestCode}>
                                <div className="form-field">
                                    <label htmlFor="reset-email">GUC email</label>
                                    <input id="reset-email" type="email" autoComplete="email" placeholder="name@guc.edu.eg" value={email} onChange={(event) => setEmail(event.target.value)} aria-describedby="reset-email-hint" required autoFocus />
                                    <small className="field-hint" id="reset-email-hint">Use your @guc.edu.eg or @student.guc.edu.eg account.</small>
                                </div>
                                <Button className="auth-submit" variant="primary" type="submit" loading={loading}>
                                    {loading ? "Sending code..." : "Send reset code"}
                                </Button>
                            </form>
                        </>
                    )}

                    {step === "reset" && (
                        <>
                            <div className="auth-heading">
                                <span className="auth-heading-icon"><MailCheck size={20} /></span>
                                <h2>Check your GUC email</h2>
                                <p>Enter the code sent for <strong>{email}</strong>.</p>
                            </div>
                            {notice && <Alert tone="info">{notice}</Alert>}
                            {previewUrl && (
                                <Alert tone="info">
                                    This email went to a test inbox. <a href={previewUrl} target="_blank" rel="noopener noreferrer">View the email <ExternalLink size={13} aria-hidden="true" /></a>
                                </Alert>
                            )}
                            {error && <Alert tone="error">{error}</Alert>}
                            <form className="auth-form" onSubmit={resetPassword}>
                                <div className="form-field">
                                    <label htmlFor="reset-code">Six-digit code</label>
                                    <input className="otp-input" id="reset-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="000000" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} required autoFocus />
                                </div>
                                <div className="form-field">
                                    <label htmlFor="new-password">New password</label>
                                    <div className="password-field">
                                        <input id="new-password" type={showPassword ? "text" : "password"} autoComplete="new-password" maxLength={128} placeholder="Create a secure password" value={passwords.password} onChange={(event) => setPasswords((value) => ({ ...value, password: event.target.value }))} required />
                                        <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
                                    </div>
                                </div>
                                <div className="password-rules" aria-label="Password requirements">
                                    <span className={passwordChecks.length ? "met" : ""}><Check size={13} /> 8+ characters</span>
                                    <span className={passwordChecks.upper && passwordChecks.lower ? "met" : ""}><Check size={13} /> Upper and lowercase</span>
                                    <span className={passwordChecks.number ? "met" : ""}><Check size={13} /> One number</span>
                                    <span className={passwordChecks.special ? "met" : ""}><Check size={13} /> One special character</span>
                                </div>
                                <div className="form-field">
                                    <label htmlFor="confirm-password">Confirm new password</label>
                                    <input id="confirm-password" type={showPassword ? "text" : "password"} autoComplete="new-password" maxLength={128} aria-invalid={passwords.confirmPassword.length > 0 && !passwordsMatch} aria-describedby="password-match-hint" placeholder="Repeat your new password" value={passwords.confirmPassword} onChange={(event) => setPasswords((value) => ({ ...value, confirmPassword: event.target.value }))} required />
                                    {passwords.confirmPassword.length > 0 && <small className={`field-hint ${passwordsMatch ? "field-hint-success" : "field-hint-error"}`} id="password-match-hint">{passwordsMatch ? "Passwords match." : "Passwords do not match."}</small>}
                                </div>
                                <Button className="auth-submit" variant="primary" type="submit" loading={loading} disabled={code.length !== 6 || !passwordIsValid || !passwordsMatch}>
                                    {loading ? "Updating password..." : "Reset password"}
                                </Button>
                            </form>
                            <button className="resend-button" type="button" onClick={requestCode} disabled={loading || resendSeconds > 0}>
                                {resendSeconds > 0 ? `Send another code in ${resendSeconds}s` : "Send another code"}
                            </button>
                        </>
                    )}

                    {step === "success" && (
                        <div className="auth-success" role="status">
                            <span className="success-mark"><Check size={28} /></span>
                            <h2>Password updated</h2>
                            <p>{notice}</p>
                            <button className="btn btn-primary auth-submit" type="button" onClick={() => navigate("/login", { replace: true, state: { message: "Password updated successfully. Sign in with your new password." } })}>
                                Continue to sign in <ArrowRight size={18} />
                            </button>
                        </div>
                    )}
                </div>
            </section>
        </main>
    );
}
