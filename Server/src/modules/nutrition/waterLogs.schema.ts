import { z } from "zod";
import { isValidDateString } from "../../utils/date.js";

export const createWaterLogSchema = z.object({
  // `.int()` rejects decimals like 250.5 because `amount_ml` is an integer column in Postgres.
  // `.positive()` requires `> 0`, matching the database CHECK constraint.
  amountMl: z
    .number({ error: "Water amount must be a number" })
    .int({ error: "Water amount must be a whole number in ml" })
    .positive({ error: "Water amount must be greater than 0 ml" })
    .max(5000, { error: "Single water entry cannot exceed 5000 ml" }),

  // Optional: if omitted, the service derives today from `users.timezone`
  loggedOn: z
    .string({ error: "Date must be a string" })
    .trim()
    .refine(isValidDateString, {
      error: "Use a valid YYYY-MM-DD calendar date",
    })
    .optional(),
});

// Reuses the Zod rules as a TypeScript type so we don't duplicate the object shape
export type CreateWaterLogInput = z.infer<typeof createWaterLogSchema>;