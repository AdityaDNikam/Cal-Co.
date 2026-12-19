import rateLimit from "express-rate-limit";
import { AppError } from "../utils/AppError.js";

export const authRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15-minute rolling window (in milliseconds)
    limit: 20, // Max 20 requests per IP per window (good for dev testing; tighten in prod)
    standardHeaders: "draft-8", // Sends the modern combined `RateLimit` header
    legacyHeaders: false, // Disables older `X-RateLimit-*` headers
    handler: (_req, _res, next) => {
        next(
            new AppError(
                429,
                "RATE_LIMITED",
                "Too many auth attempts, please try again later"
            )
        );
    },
});