import "dotenv/config";
import mongoose from "mongoose";

/**
 * Turns a local mongod started with `replication.replSetName` into a one-member replica set,
 * which MongoDB requires for transactions (the course CSV import uses them). Safe to run again.
 */
const uri = process.env.LOCAL_MONGO_ADMIN_URI || "mongodb://127.0.0.1:27017/?directConnection=true";
const SET_NAME = "rs0";
const HOST = "127.0.0.1:27017";

const client = new mongoose.mongo.MongoClient(uri, { serverSelectionTimeoutMS: 5000 });

async function waitForPrimary(admin) {
    for (let attempt = 0; attempt < 30; attempt += 1) {
        const { isWritablePrimary } = await admin.command({ hello: 1 });
        if (isWritablePrimary) return;
        await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error("The replica set did not elect a primary in time.");
}

try {
    await client.connect();
    const admin = client.db("admin");
    try {
        await admin.command({ replSetInitiate: { _id: SET_NAME, members: [{ _id: 0, host: HOST }] } });
        console.log(`[db] replica set ${SET_NAME} initiated on ${HOST}`);
    } catch (error) {
        if (error.codeName !== "AlreadyInitialized") throw error;
        console.log(`[db] replica set already initiated`);
    }
    await waitForPrimary(admin);
    console.log("[db] primary is ready; transactions are available");
} catch (error) {
    if (error.codeName === "NoReplicationEnabled") {
        console.error('[db] mongod is not running with a replica set. Add this to mongod.cfg and restart it:\nreplication:\n  replSetName: rs0');
    } else {
        console.error(`[db] ${error.message}`);
    }
    process.exitCode = 1;
} finally {
    await client.close();
}
