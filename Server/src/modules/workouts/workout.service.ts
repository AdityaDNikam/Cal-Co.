// `import type` brings in Prisma's generated row types for compile-time checks only
import type { Workout, WorkoutSet } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { AppError } from "../../utils/AppError.js";
import {
    addDays,
    formatDateOnly,
    getLocalTodayDate,
    parseDateString,
} from "../../utils/date.js";
import type {
    CreateWorkoutInput,
    UpdateWorkoutInput,
} from "./workout.schema.js";

// Combines a parent `Workout` row with its loaded child `sets` array
type WorkoutWithSets = Workout & { sets: WorkoutSet[] };

function round2(value: number): number {
    return Math.round(value * 100) / 100;
}

// Converts Prisma Date and Decimal objects into clean JSON values
function formatWorkout(workout: WorkoutWithSets) {
    return {
        id: workout.id,
        title: workout.title,
        performedOn: formatDateOnly(workout.performedOn),
        durationMin: workout.durationMin,
        notes: workout.notes,
        createdAt: workout.createdAt,
        sets: workout.sets.map((set) => ({
            id: set.id,
            exerciseName: set.exerciseName,
            setOrder: set.setOrder,
            reps: set.reps,
            weightKg: set.weightKg !== null ? Number(set.weightKg) : null,
        })),
    };
}

async function resolvePerformedOnDate(userId: string, dateStr?: string) {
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

export async function getWorkouts(
    userId: string,
    fromStr?: string,
    toStr?: string
) {
    let fromDate: Date;
    let toDate: Date;

    if (!fromStr || !toStr) {
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { timezone: true },
        });

        if (!user) {
            throw new AppError(404, "NOT_FOUND", "User not found");
        }

        const todayLocalDate = getLocalTodayDate(user.timezone);
        toDate = toStr ? parseDateString(toStr) : todayLocalDate;
        fromDate = fromStr ? parseDateString(fromStr) : addDays(toDate, -29);
    } else {
        fromDate = parseDateString(fromStr);
        toDate = parseDateString(toStr);
    }

    if (fromDate > toDate) {
        throw new AppError(
            400,
            "VALIDATION_ERROR",
            "'from' date cannot be after 'to' date",
            {
                from: ["Must be on or before the 'to' date"],
            }
        );
    }

    const rows = await prisma.workout.findMany({
        where: {
            userId,
            performedOn: {
                gte: fromDate,
                lte: toDate,
            },
        },
        include: {
            sets: {
                orderBy: { setOrder: "asc" },
            },
        },
        // Newest sessions first
        orderBy: [{ performedOn: "desc" }, { createdAt: "desc" }],
    });

    return {
        from: formatDateOnly(fromDate),
        to: formatDateOnly(toDate),
        workouts: rows.map(formatWorkout),
    };
}

export async function createWorkout(userId: string, input: CreateWorkoutInput) {
    const performedOn = await resolvePerformedOnDate(userId, input.performedOn);

    // Prisma nested write: creates the workout AND all child sets atomically in one transaction.
    // `setOrder` is auto-assigned from the array position (1, 2, 3...).
    const created = await prisma.workout.create({
        data: {
            userId, // Always from the verified JWT
            title: input.title,
            performedOn,
            durationMin: input.durationMin ?? null,
            notes: input.notes ?? null,
            sets: {
                create: input.sets.map((set, index) => ({
                    exerciseName: set.exerciseName,
                    setOrder: index + 1,
                    reps: set.reps,
                    weightKg: set.weightKg != null ? round2(set.weightKg) : null,
                })),
            },
        },
        include: {
            sets: {
                orderBy: { setOrder: "asc" },
            },
        },
    });

    return formatWorkout(created);
}

export async function getWorkoutById(userId: string, workoutId: string) {
    // Ownership check: both `id` AND `userId` must match
    const workout = await prisma.workout.findFirst({
        where: {
            id: workoutId,
            userId,
        },
        include: {
            sets: {
                orderBy: { setOrder: "asc" },
            },
        },
    });

    if (!workout) {
        throw new AppError(404, "NOT_FOUND", "Workout not found");
    }

    return formatWorkout(workout);
}

export async function updateWorkout(
    userId: string,
    workoutId: string,
    input: UpdateWorkoutInput
) {
    const existing = await prisma.workout.findFirst({
        where: {
            id: workoutId,
            userId,
        },
    });

    if (!existing) {
        throw new AppError(404, "NOT_FOUND", "Workout not found");
    }

    // Transaction keeps the workout edit and full set replacement all-or-nothing
    const updated = await prisma.$transaction(async (tx) => {
        await tx.workout.update({
            where: {
                id: existing.id,
                userId,
            },
            data: {
                title: input.title ?? existing.title,
                performedOn: input.performedOn
                    ? parseDateString(input.performedOn)
                    : existing.performedOn,
                // `!== undefined` lets clients send `null` explicitly to clear optional fields
                durationMin:
                    input.durationMin !== undefined
                        ? input.durationMin
                        : existing.durationMin,
                notes: input.notes !== undefined ? input.notes : existing.notes,
            },
        });

        // Only replace sets if the client included `sets` in the PATCH body
        if (input.sets !== undefined) {
            await tx.workoutSet.deleteMany({
                where: { workoutId: existing.id },
            });

            if (input.sets.length > 0) {
                await tx.workoutSet.createMany({
                    data: input.sets.map((set, index) => ({
                        workoutId: existing.id,
                        exerciseName: set.exerciseName,
                        setOrder: index + 1,
                        reps: set.reps,
                        weightKg: set.weightKg != null ? round2(set.weightKg) : null,
                    })),
                });
            }
        }

        return tx.workout.findUnique({
            where: { id: existing.id },
            include: {
                sets: {
                    orderBy: { setOrder: "asc" },
                },
            },
        });
    });

    if (!updated) {
        throw new AppError(404, "NOT_FOUND", "Workout not found");
    }

    return formatWorkout(updated);
}

export async function deleteWorkout(userId: string, workoutId: string) {
    // Single atomic query checks ownership + deletes.
    // Postgres `onDelete: Cascade` removes all linked `workout_sets` automatically.
    const result = await prisma.workout.deleteMany({
        where: {
            id: workoutId,
            userId,
        },
    });

    if (result.count === 0) {
        throw new AppError(404, "NOT_FOUND", "Workout not found");
    }
}