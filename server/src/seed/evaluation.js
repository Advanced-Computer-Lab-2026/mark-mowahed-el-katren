import "dotenv/config";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { access, mkdir, open, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";

const serverRoot = fileURLToPath(new URL("../../", import.meta.url));
const directory = path.join(serverRoot, ".evaluation");
const databaseName = "university_evaluation";
const mongoPort = 27028;
const command = process.argv[2];
const check = command === "check";
const seeds = [["seed.js"], ["seed-courses.js"], ["seed-transcripts.js"], ["seed-member2.js", "--yes"],
    ["seed-member9.js", "--yes"], ["seed-demo-students.js", "--yes"], ["seed-sprint2.js"]];
let database, apiServer, seedChild, lock, stopping = false;
const readJson = async (name) => JSON.parse(await readFile(path.join(directory, name), "utf8"));
const writeJson = (name, data) => writeFile(path.join(directory, name), `${JSON.stringify(data, null, 2)}\n`);

async function assertPortFree(port) {
    const probe = net.createServer();
    await new Promise((resolve, reject) => {
        probe.once("error", () => reject(new Error(`Port ${port} is busy. Stop the other evaluation/demo process before continuing.`)));
        probe.listen(port, "127.0.0.1", resolve);
    });
    await new Promise((resolve) => probe.close(resolve));
}

async function acquireLock() {
    const lockPath = path.join(directory, "runner.lock");
    try { lock = await open(lockPath, "wx"); }
    catch (error) {
        if (error.code !== "EEXIST") throw error;
        const pid = Number(await readFile(lockPath, "utf8"));
        assert(Number.isSafeInteger(pid) && pid > 0, "Invalid evaluation lock: inspect .evaluation/runner.lock manually.");
        let alive = true;
        try { process.kill(pid, 0); } catch (probeError) { if (probeError.code === "ESRCH") alive = false; }
        if (alive) throw new Error("An evaluation process is already running. Stop it before preparing/resetting/inspecting.");
        await unlink(lockPath);
        lock = await open(lockPath, "wx");
    }
    await lock.writeFile(String(process.pid));
}

async function binaryOptions() {
    if (process.env.MONGOMS_SYSTEM_BINARY) return { systemBinary: process.env.MONGOMS_SYSTEM_BINARY };
    if (process.platform === "win32") {
        const root = path.join(process.env.ProgramFiles || "C:\\Program Files", "MongoDB", "Server");
        const versions = (await readdir(root).catch(() => [])).filter((v) => /^\d+\.\d+$/.test(v)).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
        for (const version of versions) {
            const executable = path.join(root, version, "bin", "mongod.exe");
            if (await access(executable).then(() => true, () => false)) return { systemBinary: executable };
        }
    }
    return { version: "7.0.24" };
}

async function runSeed([name, ...args], env) {
    console.log(`[evaluation] Preparing ${name}`);
    const output = await new Promise((resolve, reject) => {
        let output = "";
        seedChild = spawn(process.execPath, [path.join(serverRoot, "src", "seed", name), ...args], {
            env, cwd: serverRoot, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
        });
        for (const stream of [seedChild.stdout, seedChild.stderr]) stream.on("data", (data) => { output += data; });
        seedChild.once("error", reject);
        seedChild.once("exit", (code) => code === 0 ? resolve(output) : reject(new Error(`${name} failed:\n${output}`)));
    });
    // A swallowed notification error must not silently pass the fixture build.
    if (/could not notify|could not send/i.test(output)) throw new Error(`${name} encountered a notification error:\n${output}`);
}

async function startApi(port = 0) {
    const app = (await import("../app.js")).default;
    apiServer = await new Promise((resolve, reject) => {
        const instance = app.listen(port, "127.0.0.1", () => resolve(instance));
        instance.once("error", reject);
    });
    return `http://127.0.0.1:${apiServer.address().port}/api`;
}

async function prepareMapping(users) {
    const config = await readJson("inboxes.json").catch((error) => {
        if (error.code === "ENOENT") return null;
        throw error;
    });
    if (!config) {
        console.log("[evaluation] No private inboxes.json: real email stays blocked until routing is configured.");
        return;
    }
    assert(Array.isArray(config.inboxes) && config.inboxes.length === 10, "inboxes.json must contain the ten approved inboxes.");
    const allowedRecipients = config.inboxes.map((email) => email.trim().toLowerCase());
    assert(new Set(allowedRecipients).size === 10, "Inbox list must contain ten unique addresses.");
    const routes = Object.fromEntries(users.map((user, index) => [user.email, user.role === "coordinator"
        ? config.coordinatorInbox.toLowerCase() : allowedRecipients[index % allowedRecipients.length]]));
    const mapping = { allowedRecipients, routes };
    const { mapEvaluationRecipients } = await import("../config/mailer.js");
    for (const email of Object.keys(routes)) mapEvaluationRecipients(email, mapping);
    await writeJson("mail-routing.json", mapping);
    console.log(`[evaluation] Private delivery routes prepared for ${users.length} accounts. No recipient mappings are returned to the UI.`);
}

async function saveEvaluationArtifacts(manifest, cases, inventory) {
    await prepareMapping(inventory.users);
    await writeJson("manifest.json", { ...manifest, evaluationCases: cases });
    await writeJson("inventory.json", inventory);
    const csv = (row) => row.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(",");
    const rows = [["Login", "Name", "Role", "Student type", "Student ID", "Faculty", "Major", "Semester", "GPA", "Standing", "Active", "Scenario"]];
    for (const user of inventory.users) rows.push([user.email, user.fullName, user.role, user.studentType, user.studentId, user.faculty,
        user.major, user.currentSemester, user.gpa, user.academicStanding, user.isActive, cases.find((c) => c.email === user.email)?.scenario]);
    await writeFile(path.join(directory, "accounts.csv"), `\uFEFF${rows.map(csv).join("\r\n")}\r\n`);
    await mkdir(path.join(directory, "fixtures"), { recursive: true });
    await writeFile(path.join(directory, "fixtures", "sprint2-results.csv"), `\uFEFF${[
        ["Login", "Scenario", "Actual", "Verdict", "Tester", "Evidence"],
        ...cases.map((c) => [c.email, c.scenario, "", "NOT RUN", "", ""]),
    ].map(csv).join("\r\n")}\r\n`);
}

async function stop() {
    if (stopping) return;
    stopping = true;
    if (seedChild?.exitCode === null) {
        await new Promise((resolve) => { seedChild.once("exit", resolve); seedChild.kill(); });
    }
    if (apiServer) {
        apiServer.closeAllConnections();
        await new Promise((resolve) => apiServer.close(resolve));
    }
    await mongoose.disconnect();
    // Persistent files are never removed on stop. Only the disposable check database is cleaned.
    await database?.stop({ doCleanup: check, force: false });
    if (lock) {
        await lock.close();
        await unlink(path.join(directory, "runner.lock"));
    }
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop().then(() => process.exit(0)));

async function main() {
    assert(["prepare", "reset", "start", "inspect", "check", "compact", "mail-test"].includes(command), "Use an evaluation command from package.json.");
    assert(process.env.NODE_ENV !== "production", "Evaluation mode is local development only.");
    process.env.EVALUATION_MODE = "1";
    process.env.EVALUATION_MAIL_MODE = ["prepare", "reset", "check", "compact"].includes(command) ? "capture" : "smtp";
    process.env.EVALUATION_MAIL_MAP = path.join(directory, "mail-routing.json");
    process.env.EVALUATION_FIXTURE_OUTPUT = path.join(directory, check ? "check-fixtures" : "fixtures");
    if (command === "mail-test") {
        const { verifyMailTransport, sendMail } = await import("../config/mailer.js");
        await verifyMailTransport();
        const result = await sendMail({ to: "mina.coordinator@guc.edu.eg", subject: "GUC evaluation: real email delivery check",
            text: "This is the authorized evaluation delivery check for the coordinator account. SMTP accepted this message; confirm that it appears in the mapped inbox." });
        console.log(`[evaluation] SMTP accepted the coordinator test message (${result.messageId}). Check the mapped inbox and spam folder; SMTP acceptance alone does not prove inbox delivery.`);
        return;
    }
    await mkdir(directory, { recursive: true });
    let runtime;
    if (!check) {
        await acquireLock();
        runtime = await readJson("runtime.json").catch((error) => { if (error.code === "ENOENT") return null; throw error; });
        if (!runtime) {
            assert(command === "prepare", "Run evaluation:prepare first.");
            runtime = { database: databaseName, port: mongoPort, jwtSecret: randomBytes(32).toString("base64url") };
            await writeJson("runtime.json", runtime);
        }
        assert(runtime.database === databaseName && runtime.port === mongoPort && runtime.jwtSecret, "Evaluation ownership marker does not match this launcher.");
        await assertPortFree(mongoPort);
        await mkdir(path.join(directory, "mongo"), { recursive: true });
    }
    const apiPort = Number(process.env.EVALUATION_PORT || 5002);
    if (command === "start") await assertPortFree(apiPort);
    database = await MongoMemoryReplSet.create({ binary: await binaryOptions(),
        instanceOpts: check ? [] : [{ port: mongoPort, dbPath: path.join(directory, "mongo") }],
        replSet: { count: 1, name: check ? "evaluationCheck" : "evaluation", storageEngine: "wiredTiger", ip: "127.0.0.1" } });
    process.env.MONGO_URI = database.getUri(check ? `${databaseName}_check` : databaseName);
    process.env.JWT_SECRET = runtime?.jwtSecret || randomBytes(32).toString("base64url");
    process.env.CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
    process.env.TZ = "Africa/Cairo";
    delete process.env.STRIPE_API_BASE;
    await mongoose.connect(process.env.MONGO_URI);
    assert(mongoose.connection.host === "127.0.0.1" && mongoose.connection.name === (check ? `${databaseName}_check` : databaseName), "Refusing unexpected database target.");
    const { addEvaluationFixtures, inspectEvaluation } = await import("./evaluation-fixtures.js");
    const { compactEvaluation, verifyCompactEvaluation } = await import("./evaluation-compact.js");
    if (command === "compact") {
        const manifest = await readJson("manifest.json");
        assert(manifest.rosterVersion !== 2, "The evaluation roster is already compact. Use evaluation:start.");
        const snapshot = {};
        for (const { name } of await mongoose.connection.db.listCollections().toArray()) {
            if (!name.startsWith("system.")) snapshot[name] = await mongoose.connection.db.collection(name).find({}).toArray();
        }
        await writeFile(path.join(directory, `before-compact-${Date.now()}.ejson`), mongoose.mongo.BSON.EJSON.stringify(snapshot));
        process.env.STRIPE_SECRET_KEY = "";
        process.env.GOOGLE_CALENDAR_CLIENT_ID = "";
        process.env.GOOGLE_CALENDAR_CLIENT_SECRET = "";
        const cases = await compactEvaluation(await startApi(), manifest);
        const inventory = await inspectEvaluation({ fresh: true });
        await saveEvaluationArtifacts(manifest, cases, inventory);
        console.log(`[evaluation] Compact roster saved: ${JSON.stringify(inventory.counts)}. A private pre-change backup was saved.`);
        return;
    }
    if (["prepare", "reset", "check"].includes(command)) {
        const populated = await mongoose.connection.db.collection("users").countDocuments();
        assert(!populated || command === "reset", "Evaluation data already exists. Use evaluation:start to continue, or evaluation:reset to intentionally replace it.");
        if (command === "reset") {
            console.log(`[evaluation] Explicit reset of ${databaseName} on local port ${mongoPort}.`);
            await mongoose.connection.dropDatabase();
        }
        await mongoose.disconnect();
        // Block all provider calls during fixture construction, even when .env has real credentials.
        const seedEnv = { ...process.env, STRIPE_SECRET_KEY: "", GOOGLE_CALENDAR_CLIENT_ID: "", GOOGLE_CALENDAR_CLIENT_SECRET: "" };
        for (const seed of seeds) await runSeed(seed, seedEnv);
        process.env.STRIPE_SECRET_KEY = "";
        process.env.GOOGLE_CALENDAR_CLIENT_ID = "";
        process.env.GOOGLE_CALENDAR_CLIENT_SECRET = "";
        await mongoose.connect(process.env.MONGO_URI);
        const baseUrl = await startApi();
        const manifest = JSON.parse(await readFile(path.join(process.env.EVALUATION_FIXTURE_OUTPUT, "sprint2-manifest.json"), "utf8"));
        await addEvaluationFixtures(baseUrl, manifest);
        const cases = await compactEvaluation(baseUrl, manifest);
        const inventory = await inspectEvaluation({ fresh: true });
        console.log(`[evaluation] Fixture integrity passed: ${JSON.stringify(inventory.counts)}`);
        if (check) {
            await verifyCompactEvaluation(baseUrl, manifest);
            console.log("[evaluation] Disposable HTTP regression passed. Persistent evaluation records were not modified; no real email, Stripe or Google calls were made.");
        } else {
            await saveEvaluationArtifacts(manifest, cases, inventory);
            console.log("[evaluation] Prepared and saved. All logins: Password123! Run npm run evaluation:start; Ctrl+C preserves your work.");
        }
        return;
    }
    const manifest = await readJson("manifest.json");
    const identity = await mongoose.connection.db.collection("users").findOne({ email: manifest.students.review.email });
    assert(String(identity?._id) === manifest.students.review.id, "Stored manifest does not match the database. Preparation may have failed; use evaluation:reset.");
    if (command === "inspect") {
        const inventory = await inspectEvaluation();
        console.log(JSON.stringify({ counts: inventory.counts, statuses: inventory.statuses }, null, 2));
        console.log("[evaluation] Persistent identity and reference checks passed. No data was changed.");
        return;
    }
    const baseUrl = await startApi(apiPort);
    console.log(`[evaluation] Persistent API: ${baseUrl}; database: ${databaseName}, local MongoDB port ${mongoPort}.`);
    console.log("[evaluation] Client: VITE_API_URL=http://127.0.0.1:5002/api (use the port above if overridden). Never use demo:sprint2 to resume this database.");
    const { verifyMailTransport } = await import("../config/mailer.js");
    try { await verifyMailTransport(); console.log("[evaluation] SMTP connection/authentication verified. Inbox delivery still requires a real workflow or evaluation:mail-test."); }
    catch (error) { console.error(`[evaluation] Real email unavailable: ${error.message} Configure server/.env and restart; there is no Ethereal fallback.`); }
    console.log(`[evaluation] Stripe test key: ${process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_") ? "configured" : "missing"}; Google credentials: ${process.env.GOOGLE_CALENDAR_CLIENT_ID && process.env.GOOGLE_CALENDAR_CLIENT_SECRET ? "configured" : "missing"}. Provider configuration is not end-to-end verification.`);
    const deadline = new Date(manifest.terms.open.advisingDeadline);
    if (deadline <= new Date()) console.warn("[evaluation] Main scenario deadline has expired. Reset deliberately to create fresh dates, or extend the term through the administrator UI.");
    // No startup reseedOverrides(). Optional reminders avoid a burst of emails on first launch.
    if (process.env.EVALUATION_REMINDERS === "true") {
        const { startAdvisingDeadlineReminderScheduler } = await import("../services/advisingDeadlineReminders.js");
        startAdvisingDeadlineReminderScheduler();
    }
    console.log("[evaluation] Ctrl+C stops the API and MongoDB; database, sessions and calendar connections remain saved.");
    if (process.argv.includes("--smoke")) {
        const { evaluationApi } = await import("./evaluation-fixtures.js");
        const api = evaluationApi(baseUrl);
        for (const actor of ["mina.coordinator@guc.edu.eg", "nadia.admin@guc.edu.eg", "salma.advisor@guc.edu.eg", "eval.current-normal@student.guc.edu.eg"]) {
            await api(actor, "/auth/me");
        }
        await api("eval.current-normal@student.guc.edu.eg", "/calendar/status");
        console.log("[evaluation] Persistent startup and four-role login smoke checks passed; original seeded identities retained.");
        await stop();
    }
}

try {
    await main();
    if (command !== "start") await stop();
} catch (error) {
    console.error(`[evaluation] ${error.message}`);
    await stop();
    process.exitCode = 1;
}
