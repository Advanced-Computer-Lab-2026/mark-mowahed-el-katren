import { getAdvisorHandover } from "../services/advisorHandover.js";
import { askHandover } from "../services/handoverAssistant.js";

export async function readAdvisorHandover(req, res, next) {
    try {
        const handover = await getAdvisorHandover({ studentId: req.params.id, viewer: req.user });
        res.set("Cache-Control", "no-store").json(handover);
    } catch (error) {
        next(error);
    }
}

export async function askAdvisorHandover(req, res, next) {
    try {
        const reply = await askHandover({ studentId: req.params.id, viewer: req.user, question: req.body?.question });
        res.set("Cache-Control", "no-store").json(reply);
    } catch (error) {
        next(error);
    }
}
