import type { Request, Response, NextFunction } from "express";
import { AppError } from "../../utils/AppError.js";
import { isValidDateString } from "../../utils/date.js";
import type { UpsertWeightInput } from "./weights.schema.js";
import { getWeightHistory, upsertWeightForDate } from "./weights.service.js";

// Helper to narrow optional `?from=` / `?to=` query params to a validated YYYY-MM-DD string
function parseOptionalDateQuery(
  rawValue: unknown,
  fieldName: "from" | "to"
): string | undefined {
  if (rawValue === undefined) {
    return undefined;
  }

  if (typeof rawValue !== "string" || !isValidDateString(rawValue.trim())) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      `Invalid '${fieldName}' query parameter`,
      {
        [fieldName]: ["Use a valid YYYY-MM-DD calendar date"],
      }
    );
  }

  return rawValue.trim();
}

export async function getWeightsHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.userId) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication required");
    }

    const fromStr = parseOptionalDateQuery(req.query.from, "from");
    const toStr = parseOptionalDateQuery(req.query.to, "to");

    const result = await getWeightHistory(req.userId, fromStr, toStr);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function upsertWeightHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.userId) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication required");
    }

    const rawDate = req.params.date;
    const dateStr = typeof rawDate === "string" ? rawDate.trim() : "";

    if (!isValidDateString(dateStr)) {
      throw new AppError(400, "VALIDATION_ERROR", "Invalid date parameter", {
        date: ["Use a valid YYYY-MM-DD calendar date"],
      });
    }

    // Safe cast because `validateBody(upsertWeightSchema)` ran right before this handler
    const entry = await upsertWeightForDate(
      req.userId,
      dateStr,
      req.body as UpsertWeightInput
    );
    res.status(200).json({ entry });
  } catch (err) {
    next(err);
  }
}