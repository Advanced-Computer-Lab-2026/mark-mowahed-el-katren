import { randomBytes } from "node:crypto";
import SandboxGatewayPayment from "../models/SandboxGatewayPayment.js";

/**
 * Third-party payment gateways for extra-hours payments (Reqs 91, 93). Sandbox only.
 *
 * - "sandbox" (default) is built in and needs no setup. Its test checkout asks for no card details.
 * - "stripe" is Stripe Checkout in test mode, used when STRIPE_SECRET_KEY is set. Stripe's own
 *   page collects the card, so card numbers and CVVs never reach this server.
 *
 * Every provider offers createCheckout, fetchPayment, cancelCheckout and refund. Callers pass the
 * stored payment attempt. What the browser says never decides the result: fetchPayment asks the
 * gateway. It returns { state: "pending" | "succeeded" | "failed" | "cancelled", amount, currency,
 * transactionReference, reason }.
 */

const CHECKOUT_MINUTES = 30;

function gatewayError(message, statusCode = 502) {
    return Object.assign(new Error(message), { statusCode });
}

/* ---------- Built-in sandbox ---------- */

async function sandboxPayment(attempt) {
    const payment = await SandboxGatewayPayment.findOne({ idempotencyKey: String(attempt._id) });
    if (!payment) throw gatewayError("The payment gateway has no record of this payment. Try again.");
    return payment;
}

const sandbox = {
    async createCheckout({ attempt }) {
        await SandboxGatewayPayment.init();
        // $setOnInsert keeps a repeated request on the same checkout.
        const payment = await SandboxGatewayPayment.findOneAndUpdate(
            { idempotencyKey: String(attempt._id) },
            { $setOnInsert: {
                reference: `SBX-${randomBytes(8).toString("hex").toUpperCase()}`,
                amount: attempt.amount, currency: attempt.currency, state: "open",
                expiresAt: new Date(Date.now() + CHECKOUT_MINUTES * 60000),
            } },
            { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
        );
        // The sandbox's checkout is a page of this application, so there is no outside address.
        return { gatewayReference: payment.reference, checkoutUrl: null };
    },

    async fetchPayment(attempt) {
        const payment = await sandboxPayment(attempt);
        const result = { amount: payment.amount, currency: payment.currency, transactionReference: payment.transactionReference, reason: null };
        if (payment.state === "captured") return { ...result, state: "succeeded" };
        if (payment.state === "declined") return { ...result, state: "failed", reason: "The payment gateway declined the payment." };
        if (payment.state === "refunded") return { ...result, state: "failed", reason: "The gateway returned the payment." };
        if (payment.state === "cancelled") return { ...result, state: "cancelled", reason: "The gateway payment was cancelled." };
        if (payment.expiresAt.getTime() <= Date.now()) return { ...result, state: "cancelled", reason: "The gateway checkout expired before payment." };
        return { ...result, state: "pending" };
    },

    async cancelCheckout(attempt) {
        // A checkout that was already paid or declined keeps its result; the caller reads it next.
        await SandboxGatewayPayment.updateOne({ idempotencyKey: String(attempt._id), state: "open" }, { $set: { state: "cancelled" } });
    },

    async refund(attempt) {
        await SandboxGatewayPayment.updateOne({ idempotencyKey: String(attempt._id), state: "captured" }, { $set: { state: "refunded" } });
    },
};

/** The choice made on the sandbox's test checkout page. Only an open, unexpired checkout accepts one. */
export async function submitSandboxOutcome(attempt, outcome) {
    const change = outcome === "approve"
        ? { state: "captured", transactionReference: `SBX-TXN-${randomBytes(8).toString("hex").toUpperCase()}` }
        : { state: "declined" };
    await SandboxGatewayPayment.updateOne(
        { idempotencyKey: String(attempt._id), state: "open", expiresAt: { $gt: new Date() } },
        { $set: change }
    );
}

/* ---------- Stripe Checkout, test mode ---------- */

const STRIPE_API = "https://api.stripe.com/v1";
// Pinned, so an account's newer default version can't change what these requests mean.
const STRIPE_VERSION = "2026-09-30.endive";

async function stripeRequest(path, { method = "GET", body, idempotencyKey } = {}) {
    const key = process.env.STRIPE_SECRET_KEY || "";
    if (!key.startsWith("sk_test_")) throw gatewayError("The payment gateway is not available. Pay from your wallet or try again later.", 503);
    let response;
    try {
        response = await fetch(`${process.env.STRIPE_API_BASE || STRIPE_API}${path}`, {
            method,
            headers: {
                authorization: `Bearer ${key}`,
                "stripe-version": STRIPE_VERSION,
                ...(body && { "content-type": "application/x-www-form-urlencoded" }),
                ...(idempotencyKey && { "idempotency-key": idempotencyKey }),
            },
            ...(body && { body: new URLSearchParams(body) }),
            signal: AbortSignal.timeout(15000),
        });
    } catch {
        throw gatewayError("The payment gateway could not be reached. Try again.");
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        // Stripe's message may name internal settings, so it is logged rather than shown.
        console.error("[payments] Stripe refused a request:", response.status, data.error?.code ?? data.error?.type ?? "");
        throw Object.assign(gatewayError("The payment gateway could not complete this step. Try again."), { gatewayStatus: response.status });
    }
    return data;
}

const toMinorUnits = (amount) => Math.round(amount * 100);

const stripe = {
    async createCheckout({ attempt, requestId }) {
        const page = `${process.env.CLIENT_ORIGIN || "http://localhost:5173"}/student/extra-hours/${requestId}/payment/${attempt._id}`;
        const session = await stripeRequest("/checkout/sessions", {
            method: "POST",
            idempotencyKey: `checkout-${attempt._id}`,
            body: {
                mode: "payment",
                "allowed_payment_method_types[0]": "card",
                // The student always pays the approved EGP amount.
                "adaptive_pricing[enabled]": "false",
                "line_items[0][quantity]": "1",
                "line_items[0][price_data][currency]": attempt.currency.toLowerCase(),
                "line_items[0][price_data][unit_amount]": String(toMinorUnits(attempt.amount)),
                "line_items[0][price_data][product_data][name]": "GUC extra credit hours",
                client_reference_id: String(attempt._id),
                success_url: `${page}?returned=1`,
                cancel_url: `${page}?returned=cancelled`,
            },
        });
        if (!session.id || !session.url) throw gatewayError("The payment gateway could not complete this step. Try again.");
        return { gatewayReference: session.id, checkoutUrl: session.url };
    },

    async fetchPayment(attempt) {
        const session = await stripeRequest(`/checkout/sessions/${encodeURIComponent(attempt.gatewayReference)}?${new URLSearchParams({ "expand[]": "payment_intent" })}`);
        if (session.client_reference_id !== String(attempt._id)) throw gatewayError("The payment gateway returned a different payment. Nothing was applied.");
        const result = {
            amount: session.amount_total / 100,
            currency: String(session.currency).toUpperCase(),
            transactionReference: session.payment_intent?.id ?? null,
            reason: null,
        };
        if (session.payment_status === "paid") return { ...result, state: "succeeded" };
        if (session.status === "expired") {
            return session.payment_intent?.last_payment_error
                ? { ...result, state: "failed", reason: "The payment gateway declined the payment." }
                : { ...result, state: "cancelled", reason: "The gateway checkout was cancelled or expired before payment." };
        }
        return { ...result, state: "pending" };
    },

    async cancelCheckout(attempt) {
        try {
            await stripeRequest(`/checkout/sessions/${encodeURIComponent(attempt.gatewayReference)}/expire`, { method: "POST", body: {} });
        } catch (error) {
            // Stripe refuses to expire a finished checkout; the caller reads its result next.
            if (error.gatewayStatus !== 400) throw error;
        }
    },

    async refund(attempt, transactionReference) {
        await stripeRequest("/refunds", { method: "POST", idempotencyKey: `refund-${attempt._id}`, body: { payment_intent: transactionReference } });
    },
};

const PROVIDERS = { sandbox, stripe };

export function activeGatewayProvider() {
    return process.env.STRIPE_SECRET_KEY ? "stripe" : "sandbox";
}

/** An attempt always stays with the gateway that opened it, even if the setting changes later. */
export function gatewayFor(attempt) {
    return PROVIDERS[attempt.provider];
}
