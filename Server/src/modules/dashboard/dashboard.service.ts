import { prisma } from "../../db/prisma.js";
import { AppError } from "../../utils/AppError.js";
import {
  addDays,
  formatDateOnly,
  getLocalTodayDate,
  getShortWeekday,
  parseDateString,
} from "../../utils/date.js";

// Small helper to average an array of numbers, returning `null` if nothing was logged
function averageNumbers(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  const sum = values.reduce((acc, num) => acc + num, 0);
  return sum / values.length;
}

export async function getDashboardSummary(userId: string, dateStr?: string) {
  // Step 3: Load user timezone, profile completion flags, and latest targets in one query
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      timezone: true,
      profile: { select: { userId: true } },
      medicalProfile: { select: { userId: true } },
      fitnessProfile: { select: { userId: true } },
      goals: {
        where: { isActive: true },
        select: { id: true },
      },
      dailyTargets: {
        orderBy: { effectiveFrom: "desc" },
        take: 1,
      },
    },
  });

  if (!user) {
    throw new AppError(404, "NOT_FOUND", "User not found");
  }

  const isProfileComplete =
    user.profile !== null &&
    user.medicalProfile !== null &&
    user.fitnessProfile !== null &&
    user.goals.length > 0;

  const profileCompletion = isProfileComplete ? 100 : 40;
  const latestTarget = user.dailyTargets[0];

  const targetDate = dateStr
    ? parseDateString(dateStr)
    : getLocalTodayDate(user.timezone);

  // Step 4: Two non-overlapping 7-day windows
  const currentWeekStart = addDays(targetDate, -6); // targetDate - 6 .. targetDate
  const prevWeekStart = addDays(targetDate, -13); // targetDate - 13 .. targetDate - 7

  // Step 5: `Promise.all` runs these 6 independent Postgres queries at the same time
  // instead of waiting for each one to finish before starting the next.
  const [
    groupedFoodRows,
    waterTodayAgg,
    latestWeightRow,
    foodLogDateRows,
    workoutsThisWeekCount,
    workoutDateRows,
  ] = await Promise.all([
      // Prisma `groupBy` compiles to SQL:
      // SELECT logged_on, SUM(calories), SUM(protein_g) FROM food_logs ... GROUP BY logged_on
      // Crucially, dates with NO logs do NOT appear in this result array.
      prisma.foodLog.groupBy({
        by: ["loggedOn"],
        where: {
          userId,
          loggedOn: {
            gte: prevWeekStart,
            lte: targetDate,
          },
        },
        _sum: {
          calories: true,
          proteinG: true,
        },
      }),

      // Today's total water in ml (null -> 0 when nothing logged today)
      prisma.waterLog.aggregate({
        where: {
          userId,
          loggedOn: targetDate,
        },
        _sum: {
          amountMl: true,
        },
      }),

      // Latest body weight logged on or before `targetDate`
      prisma.bodyWeight.findFirst({
        where: {
          userId,
          measuredOn: { lte: targetDate },
        },
        orderBy: { measuredOn: "desc" },
        select: { weightKg: true },
      }),

      // `distinct: ["loggedOn"]` returns each calendar date once (latest 365 logged dates).
      // Used to walk backwards and compute the active streak dynamically.
      prisma.foodLog.findMany({
        where: {
          userId,
          loggedOn: { lte: targetDate },
        },
        distinct: ["loggedOn"],
        select: { loggedOn: true },
        orderBy: { loggedOn: "desc" },
        take: 365,
      }),

      // Count workouts logged in the current 7-day window
      prisma.workout.count({
        where: {
          userId,
          performedOn: {
            gte: currentWeekStart,
            lte: targetDate,
          },
        },
      }),

      // Distinct workout dates for streak tracking
      prisma.workout.findMany({
        where: {
          userId,
          performedOn: { lte: targetDate },
        },
        distinct: ["performedOn"],
        select: { performedOn: true },
        orderBy: { performedOn: "desc" },
        take: 365,
      }),
    ]);

  // Put grouped DB totals into a JS `Map` keyed by "YYYY-MM-DD" for instant lookup.
  // `<string, { calories: number; proteinG: number }>` tells TS what keys and values go inside.
  const totalsByDate = new Map<string, { calories: number; proteinG: number }>();

  for (const row of groupedFoodRows) {
    const key = formatDateOnly(row.loggedOn);
    totalsByDate.set(key, {
      // Postgres SUM returns Decimal | null -> convert to plain JS number
      calories: row._sum.calories !== null ? Number(row._sum.calories) : 0,
      proteinG: row._sum.proteinG !== null ? Number(row._sum.proteinG) : 0,
    });
  }

  // Step 6: Build the 7-day chart arrays (empty days stay `null`, NOT `0`)
  const protein = [];
  const calories = [];
  const currentProteinDays: number[] = [];
  const currentCalorieDays: number[] = [];

  for (let i = 0; i < 7; i += 1) {
    const dayDate = addDays(currentWeekStart, i);
    const key = formatDateOnly(dayDate);
    const dayLabel = getShortWeekday(dayDate);
    const dayTotals = totalsByDate.get(key);

    if (dayTotals) {
      currentProteinDays.push(dayTotals.proteinG);
      currentCalorieDays.push(dayTotals.calories);

      protein.push({
        date: key,
        day: dayLabel,
        grams: Math.round(dayTotals.proteinG),
      });
      calories.push({
        date: key,
        day: dayLabel,
        kcal: Math.round(dayTotals.calories),
      });
    } else {
      protein.push({ date: key, day: dayLabel, grams: null });
      calories.push({ date: key, day: dayLabel, kcal: null });
    }
  }

  // Collect logged days from the previous 7-day window for week-on-week comparison
  const prevProteinDays: number[] = [];
  for (let i = 0; i < 7; i += 1) {
    const key = formatDateOnly(addDays(prevWeekStart, i));
    const dayTotals = totalsByDate.get(key);
    if (dayTotals) {
      prevProteinDays.push(dayTotals.proteinG);
    }
  }

  // Step 7: Averages over logged days only
  const currentAvgProtein = averageNumbers(currentProteinDays);
  const currentAvgCalories = averageNumbers(currentCalorieDays);
  const prevAvgProtein = averageNumbers(prevProteinDays);

  let proteinChangePct: number | null = null;
  if (
    currentAvgProtein !== null &&
    prevAvgProtein !== null &&
    prevAvgProtein > 0
  ) {
    proteinChangePct = Math.round(
      ((currentAvgProtein - prevAvgProtein) / prevAvgProtein) * 100
    );
  }

  // Step 8: Calculate streak (consecutive days ending on targetDate or the day before)
  // `Set<string>` gives instant `.has("YYYY-MM-DD")` checks without looping an array.
  const activeDates = new Set<string>();
  for (const row of foodLogDateRows) {
    activeDates.add(formatDateOnly(row.loggedOn));
  }
  for (const row of workoutDateRows) {
    activeDates.add(formatDateOnly(row.performedOn));
  }

  let streakCursor: Date | null = null;
  if (activeDates.has(formatDateOnly(targetDate))) {
    streakCursor = targetDate;
  } else if (activeDates.has(formatDateOnly(addDays(targetDate, -1)))) {
    streakCursor = addDays(targetDate, -1);
  }

  let streakDays = 0;
  while (streakCursor && activeDates.has(formatDateOnly(streakCursor))) {
    streakDays += 1;
    streakCursor = addDays(streakCursor, -1);
  }

  return {
    profileCompletion,
    targets: latestTarget
      ? {
          calories: latestTarget.calories,
          proteinG: latestTarget.proteinG,
          carbsG: latestTarget.carbsG,
          fatG: latestTarget.fatG,
          waterMl: latestTarget.waterMl,
        }
      : null,
    protein,
    calories,
    averages: {
      proteinG: currentAvgProtein !== null ? Math.round(currentAvgProtein) : null,
      calories:
        currentAvgCalories !== null ? Math.round(currentAvgCalories) : null,
      proteinChangePct,
    },
    stats: {
      streakDays,
      workoutsThisWeek: workoutsThisWeekCount,
      waterTodayMl: waterTodayAgg._sum.amountMl ?? 0,
      latestWeightKg: latestWeightRow ? Number(latestWeightRow.weightKg) : null,
    },
  };
}