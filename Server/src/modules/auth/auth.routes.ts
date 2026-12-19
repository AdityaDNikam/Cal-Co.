import { Router } from "express";
import { validateBody } from "../../middleware/validate.middleware.js";
import { requireAuth } from "../../middleware/auth.middleware.js";
import { authRateLimiter } from "../../middleware/ratelimit.middleware.js";
import { signupSchema, loginSchema } from "./auth.schema.js";
import {
    signupHandler,
    loginHandler,
    refreshHandler,
    logoutHandler,
} from "./auth.controller.js";

// Explicit `: Router` annotation prevents strict TS module-portability warnings
export const authRouter: Router = Router();

// Middleware chain runs left-to-right: rate limit -> Zod validation -> controller
authRouter.post("/signup", authRateLimiter, validateBody(signupSchema), signupHandler);
authRouter.post("/login", authRateLimiter, validateBody(loginSchema), loginHandler);

// Public cookie-based rotation (no Bearer header required since the access token may be expired)
authRouter.post("/refresh", refreshHandler);

// Protected route: requires `Authorization: Bearer <accessToken>`
authRouter.post("/logout", requireAuth, logoutHandler);