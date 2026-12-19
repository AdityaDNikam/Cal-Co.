import type { CookieOptions, Request, Response, NextFunction } from "express";
import { API_PREFIX, env, REFRESH_TOKEN_DAYS } from "../../constants.js";
import { AppError } from "../../utils/AppError.js";
import * as authService from "./auth.service.js";
import type { LoginInput, SignupInput } from "./auth.schema.js";

const REFRESH_COOKIE_NAME = "refreshToken";

const refreshCookieOptions: CookieOptions = {
    httpOnly: true, // Browser JS cannot read this cookie (protects against XSS)
    // `true` in production (HTTPS-only). Keeping `false` locally allows HTTP testing in Postman.
    secure: env.NODE_ENV === "production",
    sameSite: "lax", // Blocks most cross-site CSRF posts while working on normal navigations
    path: `${API_PREFIX}/auth`, // Browser only sends this cookie to /api/v1/auth/* endpoints
    maxAge: REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000,
};

// Destructure `maxAge` out because Express `clearCookie` expects the cookie identity options
// (`path`, `httpOnly`, `sameSite`, `secure`) without `maxAge`
const { maxAge: _, ...clearCookieOptions } = refreshCookieOptions;

export async function signupHandler(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        // `as SignupInput` is safe because `validateBody(signupSchema)` already ran on this route
        const result = await authService.signup(req.body as SignupInput);

        res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, refreshCookieOptions);
        res.status(201).json({
            user: result.user,
            accessToken: result.accessToken,
        });
    } catch (err) {
        next(err); // Forward to global error handler in app.ts (works in both Express 4 & 5)
    }
}

export async function loginHandler(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const result = await authService.login(req.body as LoginInput);

        res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, refreshCookieOptions);
        res.status(200).json({
            user: result.user,
            accessToken: result.accessToken,
        });
    } catch (err) {
        next(err);
    }
}

export async function refreshHandler(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        // `req.cookies` is populated by `cookieParser()` in app.ts.
        // Type narrowed to `string` via `typeof` because cookies arrive as `any`/unknown data.
        const rawToken: unknown = req.cookies?.[REFRESH_COOKIE_NAME];
        if (typeof rawToken !== "string" || rawToken.length === 0) {
            throw new AppError(401, "UNAUTHORIZED", "Refresh token cookie is missing");
        }

        const result = await authService.refreshSession(rawToken);

        res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, refreshCookieOptions);
        res.status(200).json({
            accessToken: result.accessToken,
        });
    } catch (err) {
        next(err);
    }
}

export async function logoutHandler(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        // Type guard: proves to TypeScript that `req.userId` is definitely a `string`
        // (guaranteed at runtime because `requireAuth` runs right before this handler)
        if (!req.userId) {
            throw new AppError(401, "UNAUTHORIZED", "Authentication required");
        }

        const rawToken: unknown = req.cookies?.[REFRESH_COOKIE_NAME];
        await authService.logout(
            req.userId,
            typeof rawToken === "string" ? rawToken : undefined
        );

        res.clearCookie(REFRESH_COOKIE_NAME, clearCookieOptions);
        res.status(200).json({ message: "Logged out successfully" });
    } catch (err) {
        next(err);
    }
}