import "dotenv/config";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import net from "node:net";
import { fileURLToPath } from "node:url";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";

/**
 * Starts the API on a temporary database with the evaluation accounts, Member 9's demo students and
 * the students of every semester (docs/demo-students.md), so every machine gets the same logins. MONGO_URI in .env is never used, nothing is kept, and
 * Ctrl+C stops everything. The first run downloads MongoDB.
 */
const SOURCE = fileURLToPath(new URL("..", import.meta.url));
const MONGO_VERSION = "7.0.24";
const SEEDS = [["seed/seed.js"], ["seed/seed-courses.js"], ["seed/seed-transcripts.js"], ["seed/seed-member9.js", "--yes"], ["seed/seed-demo-students.js", "--yes"]];

// The seeds notify demo students, so their email goes to a local sink that delivers nothing.
async function startMailSink() {
    const sink = net.createServer((socket) => {
        let reading = false;
        let message = "";
        socket.on("error", () => {});
        socket.write("220 demo\r\n");
        socket.on("data", (chunk) => {
            const text = chunk.toString();
            if (reading) {
                message += text;
                if (/\r\n\.\r\n$/.test(message)) { message = ""; reading = false; socket.write("250 ok\r\n"); }
                return;
            }
            for (const line of text.split("\r\n").filter(Boolean)) {
                if (/^DATA/i.test(line)) { reading = true; socket.write("354 go\r\n"); }
                else if (/^QUIT/i.test(line)) socket.end("221 bye\r\n");
                else socket.write("250 ok\r\n");
            }
        });
    });
    await new Promise((resolve, reject) => { sink.once("error", reject); sink.listen(0, "127.0.0.1", resolve); });
    return sink;
}

async function assertPortFree(port) {
    const probe = net.createServer();
    await new Promise((resolve, reject) => {
        probe.once("error", () => reject(new Error(`Port ${port} is already in use. Stop the other server first.`)));
        probe.listen(port, resolve);
    });
    await new Promise((resolve) => { probe.close(resolve); });
}

let child = null, database = null, stopping = false;

function run([script, ...args], env, quiet) {
    return new Promise((resolve) => {
        let output = "";
        child = spawn(process.execPath, [SOURCE + script, ...args], { env, stdio: quiet ? ["ignore", "pipe", "pipe"] : "inherit" });
        if (quiet) for (const stream of [child.stdout, child.stderr]) stream.on("data", (data) => { output += data; });
        child.once("exit", (code) => resolve({ code, output }));
    });
}

async function stop(code) {
    if (stopping) return;
    stopping = true;
    if (child?.exitCode === null) child.kill();
    await database?.stop().catch(() => {});
    process.exit(code);
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop(0));

try {
    if (process.env.NODE_ENV === "production") throw new Error("Refusing to run in production.");
    await assertPortFree(Number(process.env.PORT) || 5000);
    console.log("[demo] starting a temporary database (the first run downloads MongoDB)...");
    database = await MongoMemoryReplSet.create({ binary: { version: MONGO_VERSION }, replSet: { count: 1, name: "rs0", storageEngine: "wiredTiger" } });
    const env = { ...process.env, MONGO_URI: database.getUri("university_demo"), JWT_SECRET: process.env.JWT_SECRET || randomBytes(32).toString("base64url") };
    const sink = await startMailSink();
    const seedEnv = { ...env, SMTP_HOST: "127.0.0.1", SMTP_PORT: String(sink.address().port) };
    for (const seed of SEEDS) {
        console.log(`[demo] ${seed[0]}`);
        const { code, output } = await run(seed, seedEnv, true);
        if (stopping) break;
        if (code !== 0) throw new Error(`${seed[0]} failed:\n${output}`);
        // These two list the accounts they made.
        if (seed.includes("--yes")) console.log(output);
    }
    sink.close();
    if (!stopping) {
        console.log(`[demo] payment gateway: ${process.env.STRIPE_SECRET_KEY ? "Stripe test mode" : "built-in sandbox"}. Ctrl+C stops the server and deletes the demo data.`);
        const { code } = await run(["server.js"], env, false);
        await stop(code ?? 0);
    }
} catch (error) {
    console.error(`[demo] ${error.message}`);
    await stop(1);
}
