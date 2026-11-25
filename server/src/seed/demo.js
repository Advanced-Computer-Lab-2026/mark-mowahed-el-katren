import "dotenv/config";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import net from "node:net";
import http from "node:http";
import { access, readdir } from "node:fs/promises";
import path from "node:path";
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
const sprint2 = process.argv.includes("--sprint2");
const checkOnly = sprint2 && process.argv.includes("--check");
const stripeMode = sprint2 && process.argv.includes("--stripe");
const messages = [];
let mailSink, mailViewer, apiServer;
if (sprint2) SEEDS.push(["seed/seed-sprint2.js"]);

async function mongoBinaryOptions() {
    const binary = { version: process.env.MONGOMS_VERSION || MONGO_VERSION };
    if (!sprint2 || process.env.MONGOMS_SYSTEM_BINARY || process.platform !== "win32") return binary;
    // Reuse an installed executable, never its service, port or data directory.
    const root = path.join(process.env.ProgramFiles || "C:\\Program Files", "MongoDB", "Server");
    const versions = (await readdir(root).catch(() => [])).filter((name) => /^\d+\.\d+$/.test(name))
        .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    for (const version of versions) {
        const executable = path.join(root, version, "bin", "mongod.exe");
        if (await access(executable).then(() => true, () => false)) {
            console.log(`[sprint2] using installed MongoDB ${version} executable for a separate temporary replica set.`);
            return { ...binary, systemBinary: executable };
        }
    }
    return binary;
}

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
                if (/\r\n\.\r\n$/.test(message)) { messages.push(message); message = ""; reading = false; socket.write("250 ok\r\n"); }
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
        child = spawn(process.execPath, [SOURCE + script, ...args], { env, windowsHide: true, stdio: quiet ? ["ignore", "pipe", "pipe"] : "inherit" });
        if (quiet) for (const stream of [child.stdout, child.stderr]) stream.on("data", (data) => { output += data; });
        child.once("exit", (code) => resolve({ code, output }));
        child.once("error", (error) => resolve({ code: 1, output: error.message }));
    });
}

async function stop(code) {
    if (stopping) return;
    stopping = true;
    if (child?.exitCode === null) child.kill();
    apiServer?.close();
    mailViewer?.close();
    mailSink?.close();
    if (sprint2) await import("mongoose").then((module) => module.default.disconnect()).catch(() => {});
    await database?.stop().catch(() => {});
    process.exit(code);
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop(0));

try {
    if (process.env.NODE_ENV === "production") throw new Error("Refusing to run in production.");
    if (stripeMode && checkOnly) throw new Error("Stripe mode is for manual testing; check:sprint2 uses the built-in sandbox.");
    if (stripeMode && !process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_")) throw new Error("Stripe mode requires STRIPE_SECRET_KEY=sk_test_... in server/.env.");
    if (!checkOnly) await assertPortFree(sprint2 ? 5002 : Number(process.env.PORT) || 5000);
    console.log("[demo] starting a temporary database (the first run downloads MongoDB)...");
    database = await MongoMemoryReplSet.create({ binary: await mongoBinaryOptions(), replSet: { count: 1, name: "rs0", storageEngine: "wiredTiger" } });
    const env = { ...process.env, MONGO_URI: database.getUri(sprint2 ? "university_sprint2" : "university_demo"), JWT_SECRET: randomBytes(32).toString("base64url") };
    const sink = await startMailSink();
    mailSink = sink;
    const seedEnv = { ...env, SMTP_HOST: "127.0.0.1", SMTP_PORT: String(sink.address().port), SMTP_USER: "", SMTP_PASS: "", SMTP_SECURE: "false" };
    if (sprint2) {
        Object.assign(seedEnv, { STRIPE_SECRET_KEY: "", PORT: "5002", CLIENT_ORIGIN: "http://localhost:5173", TZ: "Africa/Cairo" });
        if (!process.argv.includes("--calendar")) Object.assign(seedEnv, { GOOGLE_CALENDAR_CLIENT_ID: "", GOOGLE_CALENDAR_CLIENT_SECRET: "", GOOGLE_CALENDAR_REDIRECT_URI: "" });
    }
    for (const seed of SEEDS) {
        console.log(`[demo] ${seed[0]}`);
        const { code, output } = await run(seed, seedEnv, true);
        if (stopping) break;
        if (code !== 0) throw new Error(`${seed[0]} failed:\n${output}`);
        if (seed === SEEDS.at(-1) || seed.includes("--yes")) console.log(output);
    }
    if (sprint2 && !stopping) {
        // Import the normal app, but never call server.js's destructive reseedOverrides().
        Object.assign(process.env, seedEnv);
        // Fixture construction always uses the local sandbox. Only subsequent manual payments use Stripe.
        if (stripeMode) {
            process.env.STRIPE_SECRET_KEY = env.STRIPE_SECRET_KEY;
            delete process.env.STRIPE_API_BASE;
        }
        const mongoose = (await import("mongoose")).default;
        await mongoose.connect(seedEnv.MONGO_URI);
        const app = (await import("../app.js")).default;
        apiServer = await new Promise((resolve, reject) => {
            const server = app.listen(checkOnly ? 0 : 5002, "127.0.0.1", () => resolve(server));
            server.once("error", reject);
        });
        if (checkOnly) {
            const { verifySprint2 } = await import("./seed-sprint2.js");
            await verifySprint2(`http://127.0.0.1:${apiServer.address().port}/api`);
            console.log("[sprint2] fixture integrity and API smoke checks passed; this is not a manual acceptance pass.");
            await stop(0);
        } else {
            const { startAdvisingDeadlineReminderScheduler } = await import("../services/advisingDeadlineReminders.js");
            startAdvisingDeadlineReminderScheduler();
            mailViewer = http.createServer((_req, res) => {
                res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
                res.end(messages.map((message, index) => `MESSAGE ${index + 1}\n${message}`).join("\n\n") || "No captured email yet.");
            });
            await new Promise((resolve) => mailViewer.listen(0, "127.0.0.1", resolve));
            console.log(`[sprint2] API http://127.0.0.1:5002/api; local email http://127.0.0.1:${mailViewer.address().port}`);
            console.log("[sprint2] Client: set VITE_API_URL=http://127.0.0.1:5002/api before npm run dev. See docs/sprint-2-manual-tests.md.");
            console.log(`[sprint2] ${stripeMode ? "Stripe test mode for new gateway attempts; seeded attempts remain local sandbox fixtures." : "Built-in sandbox payments."} Ctrl+C deletes this run. No configured application database is used.`);
            // The API and SMTP listeners keep this process alive.
        }
    } else {
        sink.close();
        if (!stopping) {
            console.log(`[demo] payment gateway: ${process.env.STRIPE_SECRET_KEY ? "Stripe test mode" : "built-in sandbox"}. Ctrl+C stops the server and deletes the demo data.`);
            const { code } = await run(["server.js"], env, false);
            await stop(code ?? 0);
        }
    }
} catch (error) {
    console.error(`[demo] ${error.message}`);
    await stop(1);
}
