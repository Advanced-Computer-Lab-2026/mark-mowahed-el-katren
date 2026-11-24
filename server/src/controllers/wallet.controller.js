import mongoose from "mongoose";
import WalletTransaction from "../models/WalletTransaction.js";
import { Student } from "../models/User.js";
import { requestReference } from "../utils/extraHoursStatus.js";

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

export async function getMyWallet(req, res, next) {
    try {
        const pageValue = req.query.page === undefined ? 1 : Number(req.query.page);
        const limitValue = req.query.limit === undefined ? 25 : Number(req.query.limit);
        if (!Number.isInteger(pageValue) || pageValue < 1) throw httpError(400, "page must be a positive integer.");
        if (!Number.isInteger(limitValue) || limitValue < 1 || limitValue > 100) {
            throw httpError(400, "limit must be an integer from 1 to 100.");
        }

        const student = await Student.findOne({ _id: req.user._id, studentType: "advising" }).select("walletBalance");
        if (!student) throw httpError(404, "Advising student wallet not found.");

        const filter = { student: student._id };
        const [transactions, total] = await Promise.all([
            WalletTransaction.find(filter)
                .sort({ transactionAt: -1, _id: -1 })
                .skip((pageValue - 1) * limitValue)
                .limit(limitValue),
            WalletTransaction.countDocuments(filter),
        ]);

        return res.json({
            wallet: {
                balance: student.walletBalance ?? 0,
                currency: "EGP",
                transactions: transactions.map((transaction) => ({
                    id: transaction._id,
                    type: transaction.type,
                    amount: transaction.amount,
                    currency: transaction.currency,
                    date: transaction.transactionAt,
                    related: {
                        type: transaction.relatedEntityType, id: transaction.relatedEntityId,
                        reference: transaction.relatedEntityType === "request" ? requestReference(transaction.relatedEntityId) : null,
                    },
                    balanceAfter: transaction.balanceAfter,
                })),
                pagination: {
                    page: pageValue,
                    limit: limitValue,
                    total,
                    totalPages: Math.ceil(total / limitValue),
                },
            },
        });
    } catch (error) {
        return next(error);
    }
}
