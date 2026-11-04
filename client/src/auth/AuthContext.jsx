import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import axiosClient from "../api/axiosClient.js";

const AuthContext = createContext(null);
const TOKEN_KEY = "auth_token";
const NOTICE_KEY = "auth_notice";

export function AuthProvider({ children }) {
    const navigate = useNavigate();
    const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || "");
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    // Signing out on purpose isn't "tried to open a page while signed out", so there's nothing to return to.
    const [signedOutOnPurpose, setSignedOutOnPurpose] = useState(false);

    useEffect(() => {
        let cancelled = false;

        async function restoreSession() {
            if (!token) {
                if (!cancelled) {
                    setUser(null);
                    setLoading(false);
                }
                return;
            }

            try {
                const { data } = await axiosClient.get("/auth/me");
                if (!cancelled) setUser(data.user);
            } catch {
                localStorage.removeItem(TOKEN_KEY);
                if (!cancelled) {
                    setToken("");
                    setUser(null);
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        restoreSession();
        return () => {
            cancelled = true;
        };
    }, [token]);

    async function login(email, password) {
        const { data } = await axiosClient.post("/auth/login", { email, password });
        localStorage.setItem(TOKEN_KEY, data.token);
        setToken(data.token);
        setUser(data.user);
        setSignedOutOnPurpose(false);
        setLoading(false);
        return data.user;
    }

    function clearSession() {
        localStorage.removeItem(TOKEN_KEY);
        setToken("");
        setUser(null);
        setLoading(false);
    }

    async function logout() {
        try {
            if (token) await axiosClient.post("/auth/logout");
        } finally {
            sessionStorage.setItem(NOTICE_KEY, "You have been signed out securely.");
            setSignedOutOnPurpose(true);
            navigate("/login", { replace: true, state: { message: "You have been signed out securely." } });
            clearSession();
        }
    }

    async function refreshProfile() {
        try {
            const { data } = await axiosClient.get("/auth/me");
            setUser(data.user);
            return data.user;
        } catch (error) {
            if ([401, 403].includes(error.response?.status)) clearSession();
            throw error;
        }
    }

    const value = useMemo(
        () => ({ token, user, loading, signedOutOnPurpose, login, logout, clearSession, refreshProfile }),
        [token, user, loading, signedOutOnPurpose]
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) throw new Error("useAuth must be used within AuthProvider.");
    return context;
}
