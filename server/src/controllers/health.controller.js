
import mongoose from "mongoose";

export function getHealth(req, res) {
    const dbStates = ["disconnected", "connected", "connecting", "disconnecting"];
    const dbState = dbStates[mongoose.connection.readyState] ?? "unknown";

    res.json({
        status: "ok",
        api: "up",
        database: dbState,
        timestamp: new Date().toISOString(),
    });
}