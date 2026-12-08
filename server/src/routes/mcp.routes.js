import { Router } from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createHandoverMcpServer } from "../mcp/handoverTools.js";
import { authenticate, requireAdvisorInSystem, requireRole } from "../middleware/auth.js";

const router = Router();

router.use(authenticate, requireRole("advisor"), requireAdvisorInSystem);

// MCP over Streamable HTTP, stateless: each request gets its own server bound to the bearer token's advisor,
// so there is no session that a different user could reuse.
router.post("/", async (req, res, next) => {
    const server = createHandoverMcpServer(req.user);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => {
        transport.close();
        server.close();
    });

    try {
        await server.connect(transport);
        await transport.handleRequest(req, res, req.body);
    } catch (error) {
        if (!res.headersSent) next(error);
    }
});

// No server-to-client stream and no sessions to end.
router.all("/", (req, res) => res.set("Allow", "POST").status(405).json({ message: "Method not allowed." }));

export default router;
