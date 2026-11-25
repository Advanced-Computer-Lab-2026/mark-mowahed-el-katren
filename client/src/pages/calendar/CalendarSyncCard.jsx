import { useCallback, useEffect, useState } from "react";
import { CalendarSync, Link2, Unlink } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { showFeedback } from "../../api/actionFeedback.js";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, ErrorState, LoadingState, useConfirm } from "../../components/ui";
import { formatDateTime, formatTerm } from "../students/studentsShared.js";
import "./CalendarSync.css";

const CALLBACK_ERRORS = {
    expired: "The Google connection request expired. Start the connection again.",
    denied: "Google Calendar was not connected because access was not granted.",
    configuration: "Google Calendar is not configured for this application.",
    account: "This account cannot connect a student calendar.",
    credential: "Google did not return reusable calendar access. Try connecting again.",
    provider: "Google Calendar could not complete the connection. Try again.",
};

function requestError(error, fallback) {
    return error.response?.data?.message || (error.response ? fallback : "We could not reach the server.");
}

export default function CalendarSyncCard({ schedule, onNotice }) {
    const confirm = useConfirm();
    const [searchParams, setSearchParams] = useSearchParams();
    const [state, setState] = useState({ status: "loading" });
    const [action, setAction] = useState("");
    const [actionError, setActionError] = useState("");
    const [callbackNotice, setCallbackNotice] = useState("");

    const loadStatus = useCallback(async ({ loading = true } = {}) => {
        if (loading) setState({ status: "loading" });
        try {
            const { data } = await axiosClient.get("/calendar/status");
            setState({ status: "ready", calendar: data.calendar });
        } catch (error) {
            setState({ status: "error", message: requestError(error, "We could not load the calendar connection.") });
        }
    }, []);

    useEffect(() => {
        loadStatus();
    }, [loadStatus]);

    useEffect(() => {
        const result = searchParams.get("calendar");
        if (!result) return;

        if (result === "connected") {
            setCallbackNotice("Google Calendar is connected. You can now synchronize your processed schedule.");
            showFeedback({ title: "Google Calendar connected" });
            loadStatus({ loading: false });
        } else {
            const message = CALLBACK_ERRORS[searchParams.get("reason")] || "Google Calendar was not connected. Try again.";
            setActionError(message);
            showFeedback({ tone: "error", title: "Google Calendar connection failed", detail: message });
        }

        const next = new URLSearchParams(searchParams);
        next.delete("calendar");
        next.delete("reason");
        setSearchParams(next, { replace: true });
    }, [loadStatus, searchParams, setSearchParams]);

    async function connect() {
        setAction("connect");
        setActionError("");
        setCallbackNotice("");
        try {
            const { data } = await axiosClient.post("/calendar/google/authorize");
            window.location.assign(data.authorizationUrl);
        } catch (error) {
            setActionError(requestError(error, "We could not start the Google Calendar connection."));
            setAction("");
        }
    }

    async function synchronize() {
        setAction("sync");
        setActionError("");
        setCallbackNotice("");
        try {
            const { data } = await axiosClient.post("/calendar/sync", {
                academicTermId: schedule.academicTerm?._id ?? schedule.academicTerm,
            });
            onNotice(data.message);
            await loadStatus({ loading: false });
        } catch (error) {
            setActionError(requestError(error, "We could not synchronize your schedule."));
            await loadStatus({ loading: false });
        } finally {
            setAction("");
        }
    }

    async function disconnect() {
        const confirmed = await confirm({
            title: "Disconnect Google Calendar?",
            message: "The application will remove its saved Google credential. Events already synchronized to your Google account will remain there.",
            confirmLabel: "Disconnect",
            danger: true,
        });
        if (!confirmed) return;

        setAction("disconnect");
        setActionError("");
        setCallbackNotice("");
        try {
            const { data } = await axiosClient.delete("/calendar/connection");
            onNotice(data.message);
            await loadStatus({ loading: false });
        } catch (error) {
            setActionError(requestError(error, "We could not disconnect Google Calendar."));
        } finally {
            setAction("");
        }
    }

    if (state.status === "loading") {
        return (
            <section className="card calendar-sync-card" aria-labelledby="calendar-sync-heading">
                <h2 id="calendar-sync-heading">Google Calendar</h2>
                <LoadingState label="Loading calendar connection..." />
            </section>
        );
    }

    if (state.status === "error") {
        return (
            <section className="card calendar-sync-card" aria-labelledby="calendar-sync-heading">
                <h2 id="calendar-sync-heading">Google Calendar</h2>
                <ErrorState message={state.message} onRetry={loadStatus} />
            </section>
        );
    }

    const { calendar } = state;
    const processed = schedule?.status === "processed";
    const busy = Boolean(action);

    // Only an administrator can set this up, so there is nothing here for the student to do or read.
    if (!calendar.connected && !calendar.configured && !callbackNotice && !actionError) return null;

    return (
        <section className="card calendar-sync-card" aria-labelledby="calendar-sync-heading">
            <div className="calendar-sync-card-head">
                <div>
                    <h2 id="calendar-sync-heading">Google Calendar</h2>
                    <p>Keep your processed class schedule in a separate GUC Schedule calendar.</p>
                </div>
                {calendar.connected && !calendar.needsReconnect && <span className="badge badge-success">Connected</span>}
            </div>

            {callbackNotice && <Alert tone="success" onDismiss={() => setCallbackNotice("")}>{callbackNotice}</Alert>}
            {actionError && <Alert tone="error" onDismiss={() => setActionError("")}>{actionError}</Alert>}
            {calendar.lastSyncError && !actionError && !calendar.needsReconnect && (
                <Alert tone="warning">The last synchronization did not finish: {calendar.lastSyncError}</Alert>
            )}

            {!calendar.connected ? (
                calendar.configured ? <>
                    <p className="calendar-sync-note">Google asks for permission directly. This application never requests or stores your Google password.</p>
                    <div className="calendar-sync-actions">
                        <Button variant="primary" icon={Link2} loading={action === "connect"} disabled={busy && action !== "connect"} onClick={connect}>
                            Connect Google Calendar
                        </Button>
                    </div>
                </> : <Alert tone="warning">An administrator must configure Google OAuth before calendars can be connected.</Alert>
            ) : calendar.needsReconnect ? (
                <>
                    <Alert tone="warning">Google Calendar access expired. Connect again before synchronizing.</Alert>
                    <div className="calendar-sync-actions">
                        <Button icon={Unlink} loading={action === "disconnect"} disabled={busy && action !== "disconnect"} onClick={disconnect}>Disconnect</Button>
                        {calendar.configured && <Button variant="primary" icon={Link2} loading={action === "connect"} disabled={busy && action !== "connect"} onClick={connect}>Reconnect Google Calendar</Button>}
                    </div>
                </>
            ) : (
                <>
                    <dl className="calendar-sync-details">
                        <div><dt>Calendar</dt><dd>{calendar.calendarName}</dd></div>
                        <div><dt>Last synchronized</dt><dd>{calendar.lastSyncedAt ? formatDateTime(calendar.lastSyncedAt) : "Not synchronized yet"}</dd></div>
                        {calendar.lastSyncedTerm && <div><dt>Academic term</dt><dd>{formatTerm(calendar.lastSyncedTerm)}</dd></div>}
                    </dl>
                    {!processed && (
                        <Alert tone="warning">Your schedule must be processed before it can be synchronized. Your advisor or coordinator completes that step.</Alert>
                    )}
                    {!calendar.configured && <Alert tone="warning">Google Calendar configuration is unavailable. Disconnect this connection or ask an administrator to restore the configuration.</Alert>}
                    <div className="calendar-sync-actions">
                        <Button icon={Unlink} loading={action === "disconnect"} disabled={busy && action !== "disconnect"} onClick={disconnect}>
                            Disconnect
                        </Button>
                        {processed && calendar.configured && (
                            <Button variant="primary" icon={CalendarSync} loading={action === "sync"} disabled={busy && action !== "sync"} onClick={synchronize}>
                                Synchronize schedule
                            </Button>
                        )}
                    </div>
                </>
            )}
        </section>
    );
}
