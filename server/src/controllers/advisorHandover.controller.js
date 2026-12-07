import { getAdvisorHandover } from "../services/advisorHandover.js";

export async function readAdvisorHandover(req, res, next) {
    try {
        const handover = await getAdvisorHandover({ studentId: req.params.id, viewer: req.user });
        res.set("Cache-Control", "no-store").json(handover);
    } catch (error) {
        next(error);
    }
}
