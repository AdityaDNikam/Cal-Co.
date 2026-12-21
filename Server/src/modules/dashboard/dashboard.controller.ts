import type { Request, Response, NextFunction } from "express";
import { AppError } from "../../utils/AppError.js";
import { isValidDateString } from "../../utils/date.js";
import { getDashboardSummary } from "./dashboard.service.js";

export async function getDashboardSummaryHandler(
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

    const summary = await getDashboardSummary(req.userId, dateStr);
    res.status(200).json(summary);
  } catch (err) {
    next(err);
  }
}