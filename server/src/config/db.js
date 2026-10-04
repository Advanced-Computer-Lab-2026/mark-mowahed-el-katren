import mongoose from "mongoose";

/**
 * Connects to MongoDB using the URI in MONGO_URI.
 * Called once from server.js before the HTTP server starts listening,
 * so no route ever runs against a database that isn't ready yet.
 */
export async function connectDB() {
    const uri = process.env.MONGO_URI;

    if (!uri) {
        throw new Error("MONGO_URI is not set. Copy .env.example to .env and fill it in.");
    }

    mongoose.connection.on("connected", () => {
        console.log(`[db] connected -> ${mongoose.connection.name}`);
    });

    mongoose.connection.on("error", (err) => {
        console.error("[db] connection error:", err.message);
    });

    mongoose.connection.on("disconnected", () => {
        console.warn("[db] disconnected");
    });

    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
}