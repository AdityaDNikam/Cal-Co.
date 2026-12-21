// `import type { WaterLog }` pulls Prisma's generated row type for compile-time checks only
import type { WaterLog } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { AppError } from "../../utils/AppError.js";
import {
  formatDateOnly,
  getLocalTodayDate,
  parseDateString,
} from "../../utils/date.js";
import type { CreateWaterLogInput } from "./waterLogs.schema.js";

// Formats a raw Prisma row into clean JSON (`water_logs` has no `createdAt` column)
function formatWaterLog(log: WaterLog) {
  return {
    id: log.id,
    loggedOn: formatDateOnly(log.loggedOn),
    amountMl: log.amountMl,
  };
}

// Reuses the same local-date rule as food logs: client date if sent, else user's timezone today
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

// Prisma's `aggregate` runs SQL `SUM(amount_ml)` directly inside PostgreSQL
// (simpler equivalent of MongoDB's `$match` + `$group` `$sum` pipeline).
async function getDailyWaterTotal(userId: string, targetDate: Date) {
  const result = await prisma.waterLog.aggregate({
    where: {
      userId,
      loggedOn: targetDate,
    },
    _sum: {
      amountMl: true,
    },
  });

  // SQL SUM returns `null` when zero rows match, so `?? 0` turns `null` into 0
  return result._sum.amountMl ?? 0;
}

export async function addWaterLog(userId: string, input: CreateWaterLogInput) {
  const loggedOn = await resolveLoggedOnDate(userId, input.loggedOn);

  const created = await prisma.waterLog.create({
    data: {
      userId, // Always comes from the verified JWT, never from req.body
      loggedOn,
      amountMl: input.amountMl,
    },
  });

  const dailyTotalMl = await getDailyWaterTotal(userId, loggedOn);

  return {
    log: formatWaterLog(created),
    dailyTotalMl,
  };
}

export async function deleteWaterLog(userId: string, logId: string) {
  // 1. Fetch first so we know which date's total to recalculate after deleting.
  // Filtering by both `id` and `userId` ensures users can only undo their own logs.
  const existing = await prisma.waterLog.findFirst({
    where: {
      id: logId,
      userId,
    },
    select: {
      id: true,
      loggedOn: true,
    },
  });

  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Water log not found");
  }

  // 2. `deleteMany` with `{ id, userId }` handles the delete atomically
  // in case two requests hit Undo at the exact same moment.
  const deleted = await prisma.waterLog.deleteMany({
    where: {
      id: logId,
      userId,
    },
  });

  if (deleted.count === 0) {
    throw new AppError(404, "NOT_FOUND", "Water log not found");
  }

  const dailyTotalMl = await getDailyWaterTotal(userId, existing.loggedOn);

  return {
    date: formatDateOnly(existing.loggedOn),
    dailyTotalMl,
  };
}