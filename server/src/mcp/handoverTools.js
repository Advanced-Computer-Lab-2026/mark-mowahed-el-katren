import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import AcademicTerm from "../models/AcademicTerm.js";
import { getAdvisorHandover } from "../services/advisorHandover.js";

/**
 * Read-only MCP tools over Member 6's advisor handover. Every call goes through getAdvisorHandover, so
 * access is decided there each time. The viewer is fixed when the server is built from the signed-in
 * session: no tool takes a viewer, role or permission argument.
 */

// Adds the names and term labels a reader needs in place of bare IDs.
async function readableHandover(studentId, viewer) {
    // Through JSON, so ObjectIds and dates are plain strings.
    const handover = JSON.parse(JSON.stringify(await getAdvisorHandover({ studentId, viewer })));
    const termIds = [...new Set(handover.items.map((item) => item.termId).filter(Boolean))];
    const terms = await AcademicTerm.find({ _id: { $in: termIds } }).select("season academicYear").lean();
    const termNames = new Map(terms.map((term) => [String(term._id), `${term.season} ${term.academicYear}`]));
    const viewerId = String(viewer._id);
    const names = new Map([[viewerId, viewer.fullName], [handover.student.id, handover.student.fullName]]);

    return {
        ...handover,
        items: handover.items.map((item) => ({
            ...item,
            term: termNames.get(item.termId) ?? null,
            nextActions: item.nextActions.map(({ action, role, actor, actorId }) => {
                const id = actor?.id ?? actorId ?? null;
                return {
                    action,
                    role,
                    actorName: actor?.fullName ?? names.get(id) ?? null,
                    // An advisor action with no named person belongs to the current advisor.
                    isViewer: role === "advisor" && (id ?? viewerId) === viewerId,
                };
            }),
        })),
    };
}

const result = (data) => ({ content: [{ type: "text", text: JSON.stringify(data) }] });

function failure(error) {
    const expected = Number.isInteger(error.statusCode) && error.statusCode < 500;
    if (!expected) console.error(error.stack);
    return {
        isError: true,
        ...result({
            statusCode: expected ? error.statusCode : 500,
            message: expected ? error.message : "The handover could not be read.",
        }),
    };
}

const readOnly = { readOnlyHint: true, openWorldHint: false };

export function createHandoverMcpServer(viewer) {
    const server = new McpServer({ name: "advisor-handover", version: "1.0.0" });

    server.registerTool("list_handover_cases", {
        title: "List handover cases",
        description: "The outstanding cases of one advising student assigned to the signed-in advisor: status, deadlines, who can act next and a link to each source record.",
        inputSchema: { studentId: z.string().describe("The student's database ID.") },
        annotations: readOnly,
    }, async ({ studentId }) => {
        try {
            return result(await readableHandover(studentId, viewer));
        } catch (error) {
            return failure(error);
        }
    });

    server.registerTool("get_handover_case", {
        title: "Get one handover case",
        description: "One outstanding case from a student's handover, by record ID.",
        inputSchema: {
            studentId: z.string().describe("The student's database ID."),
            recordId: z.string().describe("A recordId returned by list_handover_cases."),
        },
        annotations: readOnly,
    }, async ({ studentId, recordId }) => {
        try {
            const handover = await readableHandover(studentId, viewer);
            // Only records already visible in this handover can be read.
            const item = handover.items.find((entry) => entry.recordId === recordId);
            if (!item) throw Object.assign(new Error("That record is not in this handover."), { statusCode: 404 });
            return result({ student: handover.student, case: item });
        } catch (error) {
            return failure(error);
        }
    });

    return server;
}
