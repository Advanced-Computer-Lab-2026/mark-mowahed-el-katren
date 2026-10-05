import mongoose from "mongoose";
import User from "../models/User.js";

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

/** Req 10: activate or deactivate an existing account without deleting it. */
export async function updateAccountStatus(req, res, next) {
    try {
        const { id } = req.params;
        if (!mongoose.isValidObjectId(id)) {
            throw httpError(404, "User not found.");
        }

        const { isActive } = req.body ?? {};
        if (typeof isActive !== "boolean") {
            throw httpError(400, "isActive must be a boolean.");
        }

        const user = await User.findById(id);
        if (!user) {
            throw httpError(404, "User not found.");
        }

        if (isActive === user.isActive) {
            return res.status(200).json({ user: user.toJSON() });
        }

        if (!isActive && user._id.equals(req.user._id)) {
            throw httpError(400, "You cannot deactivate your own account.");
        }

        if (!isActive && user.role === "administrator") {
            const activeAdministrators = await User.countDocuments({
                role: "administrator",
                isActive: true,
            });
            if (activeAdministrators <= 1) {
                throw httpError(400, "The last active administrator cannot be deactivated.");
            }
        }

        const update = isActive
            ? {
                  $set: { isActive: true, deactivatedAt: null, deactivatedBy: null },
              }
            : {
                  $set: {
                      isActive: false,
                      deactivatedAt: new Date(),
                      deactivatedBy: req.user._id,
                  },
                  // Prevent a pre-deactivation token from becoming usable again
                  // if this account is reactivated later.
                  $inc: { tokenVersion: 1 },
              };

        const updatedUser = await User.findByIdAndUpdate(id, update, {
            new: true,
            runValidators: true,
        });

        if (!updatedUser) {
            throw httpError(404, "User not found.");
        }

        return res.status(200).json({ user: updatedUser.toJSON() });
    } catch (error) {
        return next(error);
    }
}
