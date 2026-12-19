import { z } from "zod";

// Helper to verify that "YYYY-MM-DD" is a REAL calendar date and not in the future.
// Catches tricky bugs like "2026-02-31" (which JS normally rolls over to March 3).
function isValidPastDate(dateStr: string): boolean {
    const parsed = new Date(`${dateStr}T00:00:00.000Z`);
    if (Number.isNaN(parsed.getTime())) {
        return false;
    }
    // If JS rolled the date over, converting back to "YYYY-MM-DD" won't match input
    if (parsed.toISOString().slice(0, 10) !== dateStr) {
        return false;
    }
    return parsed <= new Date();
}

export const saveProfileSchema = z.object({
    personal: z.object({
        firstName: z
            .string({ error: "First name is required" })
            .trim()
            .min(1, { error: "First name cannot be empty" })
            .max(80, { error: "First name is too long" }),

        lastName: z
            .string({ error: "Last name is required" })
            .trim()
            .min(1, { error: "Last name cannot be empty" })
            .max(80, { error: "Last name is too long" }),

        dateOfBirth: z
            .string({ error: "Date of birth is required" })
            .trim()
            .regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Use YYYY-MM-DD format" })
            .refine(isValidPastDate, {
                error: "Must be a valid date in the past",
            }),

        // `z.enum([...])` only allows one of these exact strings
        gender: z.enum(["male", "female", "non_binary", "undisclosed"], {
            error: "Invalid gender option",
        }),

        // `.nullable().optional()` means the client can send a valid value, `null`, or omit it
        occupation: z
            .enum(["working_professional", "student", "retired"], {
                error: "Invalid occupation option",
            })
            .nullable()
            .optional(),

        heightCm: z
            .number({ error: "Height must be a number" })
            .min(100, { error: "Height must be at least 100 cm" })
            .max(250, { error: "Height must be at most 250 cm" }),

        weightKg: z
            .number({ error: "Weight must be a number" })
            .min(20, { error: "Weight must be at least 20 kg" })
            .max(400, { error: "Weight must be at most 400 kg" }),
    }),

    medical: z.object({
        bloodGroup: z
            .enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"], {
                error: "Invalid blood group",
            })
            .nullable()
            .optional(),

        // `.default([])` turns an omitted field into an empty array automatically
        conditions: z.array(z.string().trim().min(1)).default([]),

        otherCondition: z.string().trim().max(200).nullable().optional(),

        // No `.min(1)` here because the frontend may send "" when left blank
        note: z.string().trim().max(500).nullable().optional(),

        // `z.literal(true)` rejects `false`, missing, or anything other than exact `true`
        consent: z.literal(true, {
            error: "You must consent to storing medical information",
        }),
    }),

    fitness: z.object({
        experience: z.enum(["lt_1", "1_3", "3_5", "5_10", "gt_10"], {
            error: "Invalid experience level",
        }),

        exerciseForm: z
            .string({ error: "Exercise form is required" })
            .trim()
            .min(1, { error: "Exercise form cannot be empty" })
            .max(100),

        preferredWorkout: z
            .string({ error: "Preferred workout is required" })
            .trim()
            .min(1, { error: "Preferred workout cannot be empty" })
            .max(100),

        // `.int()` rejects decimals like 3.5 days
        daysPerWeek: z
            .number({ error: "Days per week must be a number" })
            .int({ error: "Days per week must be a whole number" })
            .min(1, { error: "Must be at least 1 day" })
            .max(7, { error: "Cannot exceed 7 days" }),

        minutesPerDay: z
            .number({ error: "Minutes per day must be a number" })
            .int({ error: "Minutes per day must be a whole number" })
            .min(20, { error: "Must be at least 20 minutes" })
            .max(600, { error: "Cannot exceed 600 minutes" }),
    }),

    goal: z.object({
        type: z.enum(["lose", "maintain", "gain", "performance"], {
            error: "Invalid goal type",
        }),

        description: z.string().trim().max(300).nullable().optional(),
    }),
});
export const manualTargetSchema = z.object({
    calories: z
        .number({ error: "Calories must be a number" })
        .int({ error: "Calories must be a whole number" })
        .min(800, { error: "Calories must be at least 800" })
        .max(10000, { error: "Calories must be at most 10000" }),

    proteinG: z
        .number({ error: "Protein must be a number" })
        .int({ error: "Protein must be a whole number" })
        .min(0, { error: "Protein cannot be negative" })
        .max(600, { error: "Protein value is too high" }),

    carbsG: z
        .number({ error: "Carbs must be a number" })
        .int({ error: "Carbs must be a whole number" })
        .min(0, { error: "Carbs cannot be negative" })
        .max(1500, { error: "Carbs value is too high" }),

    fatG: z
        .number({ error: "Fat must be a number" })
        .int({ error: "Fat must be a whole number" })
        .min(0, { error: "Fat cannot be negative" })
        .max(400, { error: "Fat value is too high" }),

    waterMl: z
        .number({ error: "Water must be a number" })
        .int({ error: "Water must be a whole number" })
        .min(500, { error: "Water must be at least 500 ml" })
        .max(12000, { error: "Water value is too high" }),
});

export type ManualTargetInput = z.infer<typeof manualTargetSchema>;

// `z.infer` reuses the exact shape from `saveProfileSchema` as a TypeScript type,
// so we don't have to manually type out all 19 fields a second time.
export type SaveProfileInput = z.infer<typeof saveProfileSchema>;