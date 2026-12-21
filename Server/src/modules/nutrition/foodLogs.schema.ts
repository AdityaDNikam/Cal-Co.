import { z } from "zod";
import { isValidDateString } from "../../utils/date.js";

// Zod 4 helper used by the controller to reject malformed `:id` URL params before hitting Postgres
export const uuidSchema = z.uuid({ error: "Invalid UUID format" });

const mealTypeSchema = z.enum(["breakfast", "lunch", "dinner", "snack"], {
  error: "Meal type must be breakfast, lunch, dinner, or snack",
});

const dateSchema = z
  .string({ error: "Date must be a string" })
  .trim()
  .refine(isValidDateString, {
    error: "Use a valid YYYY-MM-DD calendar date",
  });

export const createFoodLogSchema = z
  .object({
    // Option A fields (catalogue food)
    foodId: z.uuid({ error: "Invalid foodId format" }).nullable().optional(),

    // Option B fields (direct name + macros)
    name: z
      .string({ error: "Food name must be a string" })
      .trim()
      .min(1, { error: "Food name cannot be empty" })
      .max(120, { error: "Food name is too long" })
      .optional(),

    mealType: mealTypeSchema,

    // Optional: if omitted, the service derives today's date from `users.timezone`
    loggedOn: dateSchema.optional(),

    quantityG: z
      .number({ error: "Quantity must be a number" })
      .positive({ error: "Quantity must be greater than 0" })
      .max(5000, { error: "Quantity cannot exceed 5000g" })
      .nullable()
      .optional(),

    calories: z
      .number({ error: "Calories must be a number" })
      .min(0, { error: "Calories cannot be negative" })
      .max(20000, { error: "Calories value is too high" })
      .optional(),

    proteinG: z
      .number({ error: "Protein must be a number" })
      .min(0, { error: "Protein cannot be negative" })
      .max(2000, { error: "Protein value is too high" })
      .optional(),

    carbsG: z
      .number({ error: "Carbs must be a number" })
      .min(0, { error: "Carbs cannot be negative" })
      .max(2000, { error: "Carbs value is too high" })
      .optional(),

    fatG: z
      .number({ error: "Fat must be a number" })
      .min(0, { error: "Fat cannot be negative" })
      .max(2000, { error: "Fat value is too high" })
      .optional(),

    // Allows "ai" later in Step 9B when logging a confirmed AI meal estimate
    source: z.enum(["manual", "ai"]).optional(),
  })
  // `.superRefine` lets us write cross-field rules and attach each error to its exact field name
  .superRefine((data, ctx) => {
    if (data.foodId) {
      // Catalogue food path: quantityG is mandatory so we can calculate macros from per-100g values
      if (data.quantityG == null) {
        ctx.addIssue({
          code: "custom",
          path: ["quantityG"],
          message: "quantityG is required when logging a catalogue food",
        });
      }
      return;
    }

    // Direct entry path: check `=== undefined` (not `!data.calories`) because 0 is a valid number
    if (!data.name) {
      ctx.addIssue({
        code: "custom",
        path: ["name"],
        message: "name is required when foodId is not provided",
      });
    }
    if (data.calories === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["calories"],
        message: "calories is required when foodId is not provided",
      });
    }
    if (data.proteinG === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["proteinG"],
        message: "proteinG is required when foodId is not provided",
      });
    }
    if (data.carbsG === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["carbsG"],
        message: "carbsG is required when foodId is not provided",
      });
    }
    if (data.fatG === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["fatG"],
        message: "fatG is required when foodId is not provided",
      });
    }
  });

export const updateFoodLogSchema = z
  .object({
    name: z
      .string({ error: "Food name must be a string" })
      .trim()
      .min(1, { error: "Food name cannot be empty" })
      .max(120, { error: "Food name is too long" })
      .optional(),
    mealType: mealTypeSchema.optional(),
    loggedOn: dateSchema.optional(),
    quantityG: z
      .number({ error: "Quantity must be a number" })
      .positive({ error: "Quantity must be greater than 0" })
      .max(5000, { error: "Quantity cannot exceed 5000g" })
      .nullable()
      .optional(),
    calories: z
      .number({ error: "Calories must be a number" })
      .min(0, { error: "Calories cannot be negative" })
      .max(20000, { error: "Calories value is too high" })
      .optional(),
    proteinG: z
      .number({ error: "Protein must be a number" })
      .min(0, { error: "Protein cannot be negative" })
      .max(2000, { error: "Protein value is too high" })
      .optional(),
    carbsG: z
      .number({ error: "Carbs must be a number" })
      .min(0, { error: "Carbs cannot be negative" })
      .max(2000, { error: "Carbs value is too high" })
      .optional(),
    fatG: z
      .number({ error: "Fat must be a number" })
      .min(0, { error: "Fat cannot be negative" })
      .max(2000, { error: "Fat value is too high" })
      .optional(),
  })
  // Reject empty `{}` PATCH requests
  .refine((data) => Object.values(data).some((val) => val !== undefined), {
    error: "Provide at least one field to update",
  });

export type CreateFoodLogInput = z.infer<typeof createFoodLogSchema>;
export type UpdateFoodLogInput = z.infer<typeof updateFoodLogSchema>;