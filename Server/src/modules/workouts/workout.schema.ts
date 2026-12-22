import { z } from "zod";
import { isValidDateString } from "../../utils/date.js";

const workoutSetSchema = z.object({
    exerciseName: z
        .string({ error: "Exercise name is required" })
        .trim()
        .min(1, { error: "Exercise name cannot be empty" })
        .max(120, { error: "Exercise name is too long" }),

    reps: z
        .number({ error: "Reps must be a number" })
        .int({ error: "Reps must be a whole number" })
        .positive({ error: "Reps must be greater than 0" })
        .max(1000, { error: "Reps value is too high" }),

    // Optional / nullable for bodyweight sets. Caps at 1000 kg so it fits DECIMAL(6,2).
    weightKg: z
        .number({ error: "Weight must be a number" })
        .min(0, { error: "Weight cannot be negative" })
        .max(1000, { error: "Weight cannot exceed 1000 kg" })
        .nullable()
        .optional(),
});

const dateSchema = z
    .string({ error: "Date must be a string" })
    .trim()
    .refine(isValidDateString, {
        error: "Use a valid YYYY-MM-DD calendar date",
    });

export const createWorkoutSchema = z.object({
    title: z
        .string({ error: "Workout title is required" })
        .trim()
        .min(1, { error: "Workout title cannot be empty" })
        .max(120, { error: "Workout title is too long" }),

    // Optional: defaults to today in the user's timezone
    performedOn: dateSchema.optional(),

    durationMin: z
        .number({ error: "Duration must be a number" })
        .int({ error: "Duration must be a whole number of minutes" })
        .positive({ error: "Duration must be greater than 0 minutes" })
        .max(1440, { error: "Duration cannot exceed 1440 minutes" })
        .nullable()
        .optional(),

    notes: z.string().trim().max(1000).nullable().optional(),

    // Defaults to [] so cardio sessions without sets are valid
    sets: z
        .array(workoutSetSchema)
        .max(100, { error: "Cannot log more than 100 sets in one workout" })
        .default([]),
});

export const updateWorkoutSchema = z
    .object({
        title: z
            .string({ error: "Workout title must be a string" })
            .trim()
            .min(1, { error: "Workout title cannot be empty" })
            .max(120, { error: "Workout title is too long" })
            .optional(),

        performedOn: dateSchema.optional(),

        durationMin: z
            .number({ error: "Duration must be a number" })
            .int({ error: "Duration must be a whole number of minutes" })
            .positive({ error: "Duration must be greater than 0 minutes" })
            .max(1440, { error: "Duration cannot exceed 1440 minutes" })
            .nullable()
            .optional(),

        notes: z.string().trim().max(1000).nullable().optional(),

        // Optional on PATCH: if omitted, existing sets stay intact; if provided, replaces all sets
        sets: z
            .array(workoutSetSchema)
            .max(100, { error: "Cannot log more than 100 sets in one workout" })
            .optional(),
    })
    .refine((data) => Object.values(data).some((val) => val !== undefined), {
        error: "Provide at least one field to update",
    });

export type CreateWorkoutInput = z.infer<typeof createWorkoutSchema>;
export type UpdateWorkoutInput = z.infer<typeof updateWorkoutSchema>;