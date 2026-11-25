import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { reportSuccess } from "../../api/actionFeedback.js";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, ErrorState, LoadingState, PageHeader, Sheet, SheetSection } from "../../components/ui";
import { money } from "./extraHoursShared.jsx";
import "./ExtraHours.css";

/**
 * One gateway payment (Reqs 91, 93). For the sandbox this is the gateway's test checkout; for
 * Stripe it is the page the student returns to, which asks the server what Stripe recorded.
 */
export default function ExtraHoursCheckoutPage() {
    const { requestId, paymentId } = useParams();
    const { search } = useLocation();
    const navigate = useNavigate();
    const [data, setData] = useState(null);
    const [loadError, setLoadError] = useState(""), [canRetry, setCanRetry] = useState(true), [error, setError] = useState("");
    const [busy, setBusy] = useState(""), [reload, setReload] = useState(0);
    const inFlight = useRef(false);
    const listParams = new URLSearchParams(search);
    // Set by Stripe on the way back from its page.
    const returned = listParams.has("returned");
    listParams.delete("returned");
    const requestPath = `/student/extra-hours/${requestId}${listParams.size ? `?${listParams}` : ""}`;
    const paymentApi = `/extra-hours/requests/${requestId}/payments/${paymentId}`;

    useEffect(() => {
        const controller = new AbortController();
        setData(null); setLoadError(""); setCanRetry(true);
        // "check" reads the gateway; it is safe to repeat. Opening the page isn't an action, so it
        // shows no popup, except the result of paying on Stripe's page.
        axiosClient.post(`${paymentApi}/check`, {}, { signal: controller.signal, feedback: false })
            .then((response) => {
                if (controller.signal.aborted) return;
                setData(response.data);
                if (!returned) return;
                reportSuccess({ ...response, config: { ...response.config, feedback: true } });
                // Once only: a refresh is not a second payment.
                navigate({ search: listParams.size ? `?${listParams}` : "" }, { replace: true });
            })
            .catch((failure) => {
                if (controller.signal.aborted) return;
                setCanRetry(![400, 404].includes(failure.response?.status));
                setLoadError(failure.response?.data?.message || "We could not load this payment.");
            });
        return () => controller.abort();
    }, [paymentApi, reload]);

    async function act(name, path, body) {
        if (inFlight.current) return;
        inFlight.current = true;
        setBusy(name); setError("");
        try {
            const { data: next } = await axiosClient.post(`${paymentApi}/${path}`, body);
            if (next.payment.status === "succeeded") {
                navigate(requestPath, { replace: true, state: { notice: next.message + (next.notificationWarning ? " Some notifications could not be delivered." : "") } });
                return;
            }
            // A failed or cancelled payment is explained on the request, where it can be retried.
            if (next.payment.status !== "pending") { navigate(requestPath, { replace: true }); return; }
            setData(next);
            if (name === "check") setError(next.message);
        } catch (failure) {
            setError(failure.response?.data?.message || "We could not reach the server. Check the payment status before trying again.");
        } finally { inFlight.current = false; setBusy(""); }
    }

    const payment = data?.payment;
    const sandbox = payment?.provider === "sandbox";
    return <section className="extra-hours-page">
        <PageHeader title={!payment || sandbox ? "Sandbox payment gateway" : "Gateway payment"} back={{ to: requestPath, label: "Back to my request" }} />
        {loadError ? <ErrorState message={loadError} onRetry={canRetry ? () => setReload((value) => value + 1) : undefined} /> : !payment ? <LoadingState label="Checking this payment..." /> : <Sheet>
            <SheetSection title={`${money(payment.amount)} to the German University in Cairo`}>
                {payment.status === "pending" && sandbox && <Alert tone="info">Test mode. No real money moves, and no card details are asked for or stored. Choose how the gateway should answer.</Alert>}
                <dl className="extra-hours-facts">
                    <div><dt>For</dt><dd>Extra hours: {data.request.requestedCourses.map((course) => course.canonicalCode).join(", ")}</dd></div>
                    <div><dt>Request ID</dt><dd>{data.request.reference}</dd></div>
                    <div><dt>Gateway reference</dt><dd className="eh-reference">{payment.gatewayReference ?? "—"}</dd></div>
                    <div><dt>Student</dt><dd>{data.request.student.fullName} · {data.request.student.studentId}</dd></div>
                </dl>
                {error && <Alert tone="error">{error}</Alert>}
                {payment.status === "pending" ? <div className="extra-hours-actions">
                    <Button className="btn-outline-danger" loading={busy === "cancel"} disabled={Boolean(busy)} onClick={() => act("cancel", "cancel")}>Cancel payment</Button>
                    {sandbox ? <>
                        <Button loading={busy === "decline"} disabled={Boolean(busy)} onClick={() => act("decline", "sandbox", { outcome: "decline" })}>Decline this payment</Button>
                        <Button variant="primary" loading={busy === "approve"} disabled={Boolean(busy)} onClick={() => act("approve", "sandbox", { outcome: "approve" })}>Pay {money(payment.amount)}</Button>
                    </> : <>
                        <Button loading={busy === "check"} disabled={Boolean(busy)} onClick={() => act("check", "check")}>Check payment status</Button>
                        {payment.checkoutUrl && <a className="btn btn-primary" href={payment.checkoutUrl}>Continue on Stripe</a>}
                    </>}
                </div> : <>
                    <Alert tone={payment.status === "succeeded" ? "success" : payment.status === "failed" ? "error" : "info"}>{payment.status === "succeeded" ? "This payment succeeded. Your extra hours are active." : payment.failureReason}</Alert>
                    <p><Link className="btn btn-primary" to={requestPath}>Open my request</Link></p>
                </>}
            </SheetSection>
        </Sheet>}
    </section>;
}
