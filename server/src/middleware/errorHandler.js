/**
 * Catches errors passed via next(err) from any route/controller and
 * returns a consistent JSON shape instead of Express's default HTML
 * error page. Mounted last in app.js, after all routes.
 */
export function errorHandler(err, req, res, next) {
    console.error(err.stack);

    const candidateStatusCode = err.statusCode ?? err.status;
    const statusCode = Number.isInteger(candidateStatusCode)
        && candidateStatusCode >= 400
        && candidateStatusCode < 600
        ? candidateStatusCode
        : 500;

    res.status(statusCode).json({
        status: "error",
        message: err.message || "Internal server error",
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
