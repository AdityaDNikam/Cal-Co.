import type { Request, Response, NextFunction } from "express";
import { AppError } from "../../utils/AppError.js";
import { isValidDateString } from "../../utils/date.js";
import { uuidSchema } from "./foodLogs.schema.js";
import type { CreateFoodLogInput, UpdateFoodLogInput } from "./foodLogs.schema.js";
import {
    getFoodLogsForDate,
    createFoodLog,
    updateFoodLog,
    deleteFoodLog,
} from "./foodLogs.services.js";

// Validates `:id` URL param cleanly (works in both Express 4 and Express 5 typings)
function parseLogId(rawId: string | string[] | undefined): string {
    const id = typeof rawId === "string" ? rawId : "";
    const result = uuidSchema.safeParse(id);
    if (!result.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Invalid food log ID", {
            id: ["Must be a valid UUID"],
        });
    }
    return result.data;
}

export async function getFoodLogsHandler(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        if (!req.userId) {
            throw new AppError(401, "UNAUTHORIZED", "Authentication required");
        }

        const rawDate = req.query.date;
        let dateStr: string | undefined;

        if (rawDate !== undefined) {
            if (typeof rawDate !== "string" || !isValidDateString(rawDate.trim())) {
                throw new AppError(400, "VALIDATION_ERROR", "Invalid date query parameter", {
                    date: ["Use a valid YYYY-MM-DD calendar date"],
                });
            }
            dateStr = rawDate.trim();
        }

        const result = await getFoodLogsForDate(req.userId, dateStr);
        res.status(200).json(result);
    } catch (err) {
        next(err);
    }
}

export async function createFoodLogHandler(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        if (!req.userId) {
            throw new AppError(401, "UNAUTHORIZED", "Authentication required");
        }

        const log = await createFoodLog(req.userId, req.body as CreateFoodLogInput);
        res.status(201).json({ log });
    } catch (err) {
        next(err);
    }
}

export async function updateFoodLogHandler(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        if (!req.userId) {
            throw new AppError(401, "UNAUTHORIZED", "Authentication required");
        }

        const logId = parseLogId(req.params.id);
        const log = await updateFoodLog(
            req.userId,
            logId,
            req.body as UpdateFoodLogInput
        );
        res.status(200).json({ log });
    } catch (err) {
        next(err);
    }
}

export async function deleteFoodLogHandler(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        if (!req.userId) {
            throw new AppError(401, "UNAUTHORIZED", "Authentication required");
        }

        const logId = parseLogId(req.params.id);
        await deleteFoodLog(req.userId, logId);
        res.status(200).json({ message: "Food log deleted" });
    } catch (err) {
        next(err);
    }
}