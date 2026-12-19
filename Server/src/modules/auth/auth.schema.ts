import { z } from "zod";

// Node's built-in list of valid IANA timezones (e.g., "Asia/Kolkata").
// Adding "UTC" explicitly ensures it always passes even if a Node build only lists "Etc/UTC".
function isValidTimezone(tz: string): boolean {
    try {
        Intl.DateTimeFormat(undefined, { timeZone: tz });
        return true;
    } catch {
        return false;
    }
}

export const signupSchema = z.object({
    username: z
        .string({ error: "Username must be a string" })
        .trim()
        .min(3, { error: "Username must be at least 3 characters" })
        .max(30, { error: "Username must be at most 30 characters" })
        .regex(/^[a-zA-Z0-9_]+$/, {
            error: "Username can only contain letters, numbers, and underscores",
        }),

    // Zod 4 pattern: trim & lowercase FIRST as a string, then `.pipe()` into `z.email()`
    // (because calling `.trim()` directly on `z.email()` fails in Zod 4)
    email: z
        .string({ error: "Email is required" })
        .trim()
        .toLowerCase()
        .pipe(z.email({ error: "Invalid email address" })),

    password: z
        .string({ error: "Password is required" })
        .min(8, { error: "Password must be at least 8 characters" })
        .max(128, { error: "Password must be at most 128 characters" }),

    timezone: z
        .string()
        .trim()
        .default("UTC")
        .refine(isValidTimezone, {
            error: "Invalid IANA timezone (e.g., Asia/Kolkata, UTC)",
        }),
});

export const loginSchema = z.object({
    email: z
        .string({ error: "Email is required" })
        .trim()
        .toLowerCase()
        .pipe(z.email({ error: "Invalid email address" })),

    password: z
        .string({ error: "Password is required" })
        .min(1, { error: "Password is required" }),
});

// `z.infer<typeof schema>` extracts TypeScript types straight from the Zod schemas
// so you never have to write duplicate `interface SignupInput { ... }` definitions
export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;