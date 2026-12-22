import type { Request, Response, NextFunction } from "express";
import { AppError } from "../../utils/AppError.js";
import { isValidDateString } from "../../utils/date.js";
// Reuse `uuidSchema` from Step 7B
import { uuidSchema } from "../nutrition/foodLogs.schema.js";
import type {
  CreateWorkoutInput,
  UpdateWorkoutInput,
} from "./workout.schema.js";
import {
  getWorkouts,
  createWorkout,
  getWorkoutById,
  updateWorkout,
  deleteWorkout,
} from "./workout.service.js";

function parseWorkoutId(rawId: string | string[] | undefined): string {
  const id = typeof rawId === "string" ? rawId : "";
  const result = uuidSchema.safeParse(id);

  if (!result.success) {
    throw new AppError(400, "VALIDATION_ERROR", "Invalid workout ID", {
      id: ["Must be a valid UUID"],
    });
  }

  return result.data;
}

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

export async function getWorkoutsHandler(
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

    const result = await getWorkouts(req.userId, fromStr, toStr);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function createWorkoutHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.userId) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication required");
    }

    const workout = await createWorkout(
      req.userId,
      req.body as CreateWorkoutInput
    );
    res.status(201).json({ workout });
  } catch (err) {
    next(err);
  }
}

export async function getWorkoutByIdHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.userId) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication required");
    }

    const workoutId = parseWorkoutId(req.params.id);
    const workout = await getWorkoutById(req.userId, workoutId);
    res.status(200).json({ workout });
  } catch (err) {
    next(err);
  }
}

export async function updateWorkoutHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.userId) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication required");
    }

    const workoutId = parseWorkoutId(req.params.id);
    const workout = await updateWorkout(
      req.userId,
      workoutId,
      req.body as UpdateWorkoutInput
    );
    res.status(200).json({ workout });
  } catch (err) {
    next(err);
  }
}

export async function deleteWorkoutHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.userId) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication required");
    }

    const workoutId = parseWorkoutId(req.params.id);
    await deleteWorkout(req.userId, workoutId);
    res.status(200).json({ message: "Workout deleted" });
  } catch (err) {
    next(err);
  }
}