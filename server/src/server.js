import "dotenv/config";
import dns from "node:dns";

// Node on Windows can fail SRV lookups for mongodb+srv:// URIs (querySrv ECONNREFUSED);
// use public resolvers so the Atlas connection string resolves.
dns.setServers(["8.8.8.8", "1.1.1.1"]);
import app from "./app.js";
import { connectDB } from "./config/db.js";
import { startAdvisingDeadlineReminderScheduler } from "./services/advisingDeadlineReminders.js";
import { reseedOverrides } from "./seed/seed-overrides.js";

const PORT = process.env.PORT || 5000;

async function start() {
    try {
        await connectDB();
        startAdvisingDeadlineReminderScheduler();

        await reseedOverrides();

        app.listen(PORT, () => {
            console.log(`[server] listening on http://localhost:${PORT}`);
        });
    } catch (err) {
        console.error("[server] failed to start:", err.message);
        process.exit(1);
    }
}

start();
