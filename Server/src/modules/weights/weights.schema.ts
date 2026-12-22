import { z } from "zod"

export const upsertWeightSchema = z.object({
    weightKg: z
        .number({ error: "Weight must be a number" })
        .min(20, { error: "Minimum Weight must be 20Kg" })
        .max(400, { error: "Max Weight can be 400" })
})

export type UpsertWeightInput = z.infer<typeof upsertWeightSchema>