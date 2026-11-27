import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, SheetSection, useConfirm } from "../../components/ui";
import { money } from "./extraHoursShared.jsx";

/** Reqs 91, 93: the owning student pays an approved amount, or retries a gateway payment. */
export default function ExtraHoursPaymentSection({ request, search, onChanged, onReload }) {
    const { payment } = request;
    const navigate = useNavigate();
    const confirm = useConfirm();
    const [chosen, setMethod] = useState("");
    const [busy, setBusy] = useState(""), [error, setError] = useState("");
    const inFlight = useRef(false);
    const open = payment.openAttempt, last = payment.lastAttempt;
    const retrying = Boolean(last && ["failed", "cancelled"].includes(last.status));
    const method = chosen || (retrying ? "gateway" : "");

    async function run(name, action) {
        if (inFlight.current) return;
        inFlight.current = true;
        setBusy(name); setError("");
        try {
            await action();
        } catch (failure) {
            setError(failure.response?.data?.message || "We could not reach the server. Check the payment status before trying again.");
            // The saved request may have changed, for example when another tab paid.
            await onReload();
        } finally { inFlight.current = false; setBusy(""); }
    }
    function goToCheckout(attempt) {
        if (attempt.checkoutUrl) window.location.assign(attempt.checkoutUrl);
        else navigate(attempt.checkoutPath + search);
    }
    const message = (data) => data.message + (data.notificationWarning ? " Some notifications could not be delivered." : "");

    const payFromWallet = () => run("pay", async () => {
        if (!await confirm({ title: `Pay ${money(request.totalCost)} from your wallet?`, confirmLabel: "Pay from wallet",
            message: `Your balance will be ${money(payment.walletBalance - request.totalCost)} afterwards. Your extra hours and courses become active.` })) return;
        const { data } = await axiosClient.post(`/extra-hours/requests/${request.id}/payments/wallet`, { version: request.version });
        onChanged(data.request, message(data));
    });
    const payThroughGateway = () => run("pay", async () => {
        const { data } = await axiosClient.post(`/extra-hours/requests/${request.id}/payments/gateway`, { version: request.version });
        if (data.payment.status === "pending") goToCheckout(data.payment);
        else onChanged(data.request, data.payment.status === "succeeded" ? message(data) : "");
    });
    const check = () => run("check", async () => {
        const { data } = await axiosClient.post(`/extra-hours/requests/${request.id}/payments/${open.id}/check`);
        onChanged(data.request, data.payment.status === "succeeded" ? message(data) : "");
        if (data.payment.status === "pending") setError("The payment gateway has not finished this payment yet.");
    });
    const cancel = () => run("cancel", async () => {
        const { data } = await axiosClient.post(`/extra-hours/requests/${request.id}/payments/${open.id}/cancel`);
        onChanged(data.request, data.payment.status === "succeeded" ? message(data) : "");
    });

    return <SheetSection title="Pay now">
        {open ? <>
            <p>A gateway payment of {money(open.amount)} is open. Finish it, or cancel it to choose another way to pay.</p>
            {error && <Alert tone="error">{error}</Alert>}
            <div className="extra-hours-actions">
                <Button className="btn-outline-danger" loading={busy === "cancel"} disabled={Boolean(busy)} onClick={cancel}>Cancel gateway payment</Button>
                <Button loading={busy === "check"} disabled={Boolean(busy)} onClick={check}>Check payment status</Button>
                <Button variant="primary" loading={busy === "pay"} disabled={Boolean(busy)} onClick={payThroughGateway}>Continue payment</Button>
            </div>
        </> : <>
            {retrying && <Alert tone={last.status === "failed" ? "error" : "info"}>
                <strong>{last.status === "failed" ? "Your last gateway payment failed" : "Your last gateway payment was cancelled"}</strong>
                <p>{last.failureReason} No money was kept and no hours were applied.</p>
            </Alert>}
            {payment.blockedReason ? <Alert tone="warning">{payment.blockedReason}</Alert> : <form className="eh-section-form" noValidate onSubmit={(event) => { event.preventDefault(); if (method === "wallet") payFromWallet(); else if (method === "gateway") payThroughGateway(); }}>
                <p>Pay the full {money(request.totalCost)}. Your extra hours and courses become active only after the payment succeeds.</p>
                <fieldset className="extra-hours-fieldset" disabled={Boolean(busy)}><legend>Payment method</legend><div className="eh-settlement-options">
                    <label className={`eh-settlement-option ${method === "wallet" ? "is-selected" : ""}`}><input type="radio" name="paymentMethod" value="wallet" disabled={!payment.walletCovers} checked={method === "wallet"} onChange={() => setMethod("wallet")} /><span><strong>Wallet</strong><small>Balance {money(payment.walletBalance)}.{!payment.walletCovers && " This does not cover the amount, and payments can't be split."}</small></span></label>
                    <label className={`eh-settlement-option ${method === "gateway" ? "is-selected" : ""}`}><input type="radio" name="paymentMethod" value="gateway" checked={method === "gateway"} onChange={() => setMethod("gateway")} /><span><strong>Payment gateway</strong><small>You pay on Stripe's test page. This site never sees your card.</small></span></label>
                </div></fieldset>
                {error && <Alert tone="error">{error}</Alert>}
                <div className="extra-hours-actions"><Button variant="primary" type="submit" loading={busy === "pay"} disabled={!method}>{method === "wallet" ? `Pay ${money(request.totalCost)} from wallet` : method === "gateway" ? `${retrying ? "Retry" : "Pay"} ${money(request.totalCost)} with Stripe` : `Pay ${money(request.totalCost)}`}</Button>{!method ? <span className="muted">Choose a payment method first.</span> : method === "gateway" && <span className="muted">Stripe's checkout opens in this tab. You come back here afterwards; the payment counts only once Stripe confirms it.</span>}</div>
            </form>}
            {payment.blockedReason && error && <Alert tone="error">{error}</Alert>}
        </>}
    </SheetSection>;
}
