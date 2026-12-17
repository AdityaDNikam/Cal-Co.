import type { Request, Response, NextFunction } from "express";
// `ZodType` is the base TypeScript interface that every Zod schema (`z.object(...)`) satisfies
import type { ZodType } from "zod";
import { AppError } from "../utils/AppError.js";

// Higher-order function: takes a Zod schema and returns a standard Express middleware
export function validateBody(schema: ZodType) {
    return (req: Request, _res: Response, next: NextFunction): void => {
        // `safeParse` validates `req.body` without throwing an uncaught crash;
        // it returns `{ success: true, data }` or `{ success: false, error }`
        const result = schema.safeParse(req.body);

        if (!result.success) {
            // Collect field-level messages (e.g., { email: ["Invalid email"] })
            const fieldErrors: Record<string, string[]> = {};

            for (const issue of result.error.issues) {
                const field = issue.path.join(".") || "body";
                if (!fieldErrors[field]) {
                    fieldErrors[field] = [];
                }
                fieldErrors[field].push(issue.message);
            }

            // Passing an error to `next(err)` jumps straight to Express's global error handler
            return next(
                new AppError(400, "VALIDATION_ERROR", "Invalid request payload", fieldErrors)
            );
        }

        // Overwrite `req.body` with Zod's stripped/trimmed/parsed output
        req.body = result.data;
        next();
    };
}