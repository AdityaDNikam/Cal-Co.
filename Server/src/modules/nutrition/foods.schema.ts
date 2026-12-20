import { z } from "zod";

export const createFoodSchema = z.object({
  name: z
    .string({ error: "Food name is required" })
    .trim()
    .min(1, { error: "Food name cannot be empty" })
    .max(120, { error: "Food name is too long" }),

  // Optional typical serving size in grams (e.g., 30 for a whey scoop).
  // `.nullable().optional()` accepts a number, `null`, or omitting the field.
  servingG: z
    .number({ error: "Serving size must be a number" })
    .positive({ error: "Serving size must be greater than 0" })
    .max(10000, { error: "Serving size is too large" })
    .nullable()
    .optional(),

  // Pure fat is ~900 kcal per 100g, so 1000 catches obvious typos without blocking real foods
  kcal100g: z
    .number({ error: "Calories per 100g must be a number" })
    .min(0, { error: "Calories cannot be negative" })
    .max(1000, { error: "Calories per 100g cannot exceed 1000" }),

  // Individual macros per 100g of food can't physically exceed 100g
  protein100g: z
    .number({ error: "Protein per 100g must be a number" })
    .min(0, { error: "Protein cannot be negative" })
    .max(100, { error: "Protein per 100g cannot exceed 100g" }),

  carbs100g: z
    .number({ error: "Carbs per 100g must be a number" })
    .min(0, { error: "Carbs cannot be negative" })
    .max(100, { error: "Carbs per 100g cannot exceed 100g" }),

  fat100g: z
    .number({ error: "Fat per 100g must be a number" })
    .min(0, { error: "Fat cannot be negative" })
    .max(100, { error: "Fat per 100g cannot exceed 100g" }),
});

// Extracts a TypeScript type straight from `createFoodSchema` so we don't repeat these fields
export type CreateFoodInput = z.infer<typeof createFoodSchema>;