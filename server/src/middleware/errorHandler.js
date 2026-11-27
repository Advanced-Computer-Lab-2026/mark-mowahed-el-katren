/**
 * Catches errors passed via next(err) from any route/controller and
 * returns a consistent JSON shape instead of Express's default HTML
 * error page. Mounted last in app.js, after all routes.
 */
export function errorHandler(err, req, res, next) {
    console.error(err.stack);

    const candidateStatusCode = err.statusCode ?? err.status;
    const explicit = Number.isInteger(candidateStatusCode) && candidateStatusCode >= 400 && candidateStatusCode < 600;

    // Messages reach the UI, so unexpected errors never expose database or stack details (2026-11-27).
    if (!explicit && err.name === "CastError") {
        return res.status(400).json({ status: "error", message: "That link or record ID is not valid." });
    }
    if (!explicit && err.name === "ValidationError" && err.errors) {
        // Schema messages written for people are kept; generated ones naming internal paths are not.
        const details = Object.values(err.errors).map((item) => item.message).filter((text) => text && !/`|Path |Cast to/.test(text)).join(" ");
        return res.status(400).json({ status: "error", message: details || "Some of the information is not valid." });
    }
    if (err.type === "entity.parse.failed") {
        return res.status(400).json({ status: "error", message: "The request could not be read." });
    }

    const statusCode = explicit ? candidateStatusCode : 500;
    res.status(statusCode).json({
        status: "error",
        message: statusCode >= 500 && !explicit
            ? "Something went wrong on the server. Your changes may not have been saved; reload the page to check before trying again."
            : err.message || "Something went wrong on the server.",
    });
}

/**
 * Catches requests to routes that don't exist, so unknown API paths
 * return a clean 404 JSON body instead of falling through silently.
 */
export function notFound(req, res, next) {
    res.status(404).json({
        status: "error",
        message: `Route not found: ${req.method} ${req.originalUrl}`,
    });
}
