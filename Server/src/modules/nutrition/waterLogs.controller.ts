import type { Request, Response, NextFunction } from "express";
import { AppError } from "../../utils/AppError.js";
// Reuse `uuidSchema` from Step 7B instead of redefining it
import { uuidSchema } from "./foodLogs.schema.js";
import type { CreateWaterLogInput } from "./waterLogs.schema.js";
import { addWaterLog, deleteWaterLog } from "./waterLogs.service.js";

// Validates the `:id` route param before it ever reaches PostgreSQL
function parseWaterLogId(rawId: string | string[] | undefined): string {
  const id = typeof rawId === "string" ? rawId : "";
  const result = uuidSchema.safeParse(id);

  if (!result.success) {
    throw new AppError(400, "VALIDATION_ERROR", "Invalid water log ID", {
      id: ["Must be a valid UUID"],
    });
  }

  return result.data;
}

export async function addWaterLogHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.userId) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication required");
    }

    // Safe cast because `validateBody(createWaterLogSchema)` already ran on this route
    const result = await addWaterLog(
      req.userId,
      req.body as CreateWaterLogInput
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function deleteWaterLogHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.userId) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication required");
    }

    const logId = parseWaterLogId(req.params.id);
    const result = await deleteWaterLog(req.userId, logId);

    res.status(200).json({
      message: "Water log deleted",
      date: result.date,
      dailyTotalMl: result.dailyTotalMl,
    });
  } catch (err) {
    next(err);
  }
}