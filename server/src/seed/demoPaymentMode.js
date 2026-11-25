export function demoPaymentMode(args, env) {
    if (args.includes("--sandbox")) throw new Error("The local gateway has been removed. Use Stripe with STRIPE_SECRET_KEY in server/.env.");
    if (!args.includes("--check") && !env.STRIPE_SECRET_KEY?.startsWith("sk_test_")) {
        throw new Error("Set STRIPE_SECRET_KEY to a Stripe test key in server/.env.");
    }
    return "stripe";
}
