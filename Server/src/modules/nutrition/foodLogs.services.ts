// `import type { FoodLog }` loads Prisma's generated row type for compile-time checks only
import type { FoodLog } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { AppError } from "../../utils/AppError.js";
import {
  formatDateOnly,
  getLocalTodayDate,
  parseDateString,
} from "../../utils/date.js";
import type { CreateFoodLogInput, UpdateFoodLogInput } from "./foodLogs.schema.js";

// Rounds to 2 decimal places so numbers match Postgres DECIMAL(7,2) / DECIMAL(6,2)
function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

// Guards against Postgres numeric overflow: DECIMAL(7,2) max = 99999.99, DECIMAL(6,2) max = 9999.99
function assertMacrosFitDb(
  calories: number,
  proteinG: number,
  carbsG: number,
  fatG: number
) {
  if (
    calories > 99999.99 ||
    proteinG > 9999.99 ||
    carbsG > 9999.99 ||
    fatG > 9999.99
  ) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Calculated calories or macros exceed the allowed maximum"
    );
  }
}

// Converts Prisma Decimal objects and Date objects into clean JSON values
function formatFoodLog(log: FoodLog) {
  return {
    id: log.id,
    foodId: log.foodId,
    name: log.name,
    mealType: log.mealType,
    loggedOn: formatDateOnly(log.loggedOn),
    quantityG: log.quantityG !== null ? Number(log.quantityG) : null,
    calories: Number(log.calories),
    proteinG: Number(log.proteinG),
    carbsG: Number(log.carbsG),
    fatG: Number(log.fatG),
    source: log.source,
    createdAt: log.createdAt,
  };
}

// Uses the client's date if sent, or looks up `users.timezone` to compute local today
async function resolveLoggedOnDate(userId: string, dateStr?: string) {
  if (dateStr) {
    return parseDateString(dateStr);
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { timezone: true },
  });

  if (!user) {
    throw new AppError(404, "NOT_FOUND", "User not found");
  }

  return getLocalTodayDate(user.timezone);
}

export async function getFoodLogsForDate(userId: string, dateStr?: string) {
  const targetDate = await resolveLoggedOnDate(userId, dateStr);

  const rows = await prisma.foodLog.findMany({
    where: {
      userId,
      loggedOn: targetDate,
    },
    orderBy: { createdAt: "asc" },
  });

  const logs = rows.map(formatFoodLog);

  // Compute day totals from the formatted logs so the UI doesn't have to re-sum
  const totals = {
    calories: round2(logs.reduce((sum, item) => sum + item.calories, 0)),
    proteinG: round2(logs.reduce((sum, item) => sum + item.proteinG, 0)),
    carbsG: round2(logs.reduce((sum, item) => sum + item.carbsG, 0)),
    fatG: round2(logs.reduce((sum, item) => sum + item.fatG, 0)),
  };

  return {
    date: formatDateOnly(targetDate),
    totals,
    logs,
  };
}

export async function createFoodLog(userId: string, input: CreateFoodLogInput) {
  const loggedOn = await resolveLoggedOnDate(userId, input.loggedOn);

  // Branch A: Logging from the `foods` catalogue (shared OR this user's custom food)
  if (input.foodId) {
    if (input.quantityG == null) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "quantityG is required when logging a catalogue food"
      );
    }

    // Visibility check prevents logging another user's private custom food by guessing its UUID
    const food = await prisma.food.findFirst({
      where: {
        id: input.foodId,
        OR: [{ createdBy: null }, { createdBy: userId }],
      },
    });

    if (!food) {
      throw new AppError(404, "NOT_FOUND", "Food not found");
    }

    // Snapshot calculation: copy final macros into `food_logs` so future food edits never alter history
    const factor = input.quantityG / 100;
    const calories = round2(Number(food.kcal100g) * factor);
    const proteinG = round2(Number(food.protein100g) * factor);
    const carbsG = round2(Number(food.carbs100g) * factor);
    const fatG = round2(Number(food.fat100g) * factor);

    assertMacrosFitDb(calories, proteinG, carbsG, fatG);

    const created = await prisma.foodLog.create({
      data: {
        userId,
        foodId: food.id,
        name: food.name,
        mealType: input.mealType,
        loggedOn,
        quantityG: input.quantityG,
        calories,
        proteinG,
        carbsG,
        fatG,
        source: input.source ?? "manual",
      },
    });

    return formatFoodLog(created);
  }

  // Branch B: Logging directly with a custom name and macros (manual or confirmed AI estimate)
  if (
    !input.name ||
    input.calories === undefined ||
    input.proteinG === undefined ||
    input.carbsG === undefined ||
    input.fatG === undefined
  ) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Provide either foodId + quantityG, or name + calories/macros"
    );
  }

  const calories = round2(input.calories);
  const proteinG = round2(input.proteinG);
  const carbsG = round2(input.carbsG);
  const fatG = round2(input.fatG);

  assertMacrosFitDb(calories, proteinG, carbsG, fatG);

  const created = await prisma.foodLog.create({
    data: {
      userId,
      foodId: null,
      name: input.name,
      mealType: input.mealType,
      loggedOn,
      quantityG: input.quantityG ?? null,
      calories,
      proteinG,
      carbsG,
      fatG,
      source: input.source ?? "manual",
    },
  });

  return formatFoodLog(created);
}

export async function updateFoodLog(
  userId: string,
  logId: string,
  input: UpdateFoodLogInput
) {
  // Always filter by BOTH `id` and `userId` so users can only edit their own logs
  const existing = await prisma.foodLog.findFirst({
    where: { id: logId, userId },
  });

  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Food log not found");
  }

  const hasExplicitMacro =
    input.calories !== undefined ||
    input.proteinG !== undefined ||
    input.carbsG !== undefined ||
    input.fatG !== undefined;

  let calories = Number(existing.calories);
  let proteinG = Number(existing.proteinG);
  let carbsG = Number(existing.carbsG);
  let fatG = Number(existing.fatG);

  // If the user changed `quantityG` without overriding macros manually,
  // scale this log's own snapshot proportionally (keeps historical values independent of `foods`)
  if (
    input.quantityG != null &&
    !hasExplicitMacro &&
    existing.quantityG !== null &&
    Number(existing.quantityG) > 0
  ) {
    const ratio = input.quantityG / Number(existing.quantityG);
    calories = round2(calories * ratio);
    proteinG = round2(proteinG * ratio);
    carbsG = round2(carbsG * ratio);
    fatG = round2(fatG * ratio);
  } else {
    if (input.calories !== undefined) calories = round2(input.calories);
    if (input.proteinG !== undefined) proteinG = round2(input.proteinG);
    if (input.carbsG !== undefined) carbsG = round2(input.carbsG);
    if (input.fatG !== undefined) fatG = round2(input.fatG);
  }

  assertMacrosFitDb(calories, proteinG, carbsG, fatG);

  const updated = await prisma.foodLog.update({
    where: {
      id: existing.id,
      userId,
    },
    data: {
      name: input.name ?? existing.name,
      mealType: input.mealType ?? existing.mealType,
      loggedOn: input.loggedOn ? parseDateString(input.loggedOn) : existing.loggedOn,
      // `!== undefined` lets the user explicitly send `quantityG: null` to clear it
      quantityG: input.quantityG !== undefined ? input.quantityG : existing.quantityG,
      calories,
      proteinG,
      carbsG,
      fatG,
    },
  });

  return formatFoodLog(updated);
}

export async function deleteFoodLog(userId: string, logId: string) {
  // Using `deleteMany` with `{ id, userId }` performs the ownership check + delete
  // in ONE atomic SQL query (instead of findFirst followed by delete).
  const result = await prisma.foodLog.deleteMany({
    where: {
      id: logId,
      userId,
    },
  });

  if (result.count === 0) {
    throw new AppError(404, "NOT_FOUND", "Food log not found");
  }
}