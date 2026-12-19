import { Router } from "express";
// Swap `middlewares` to `middleware` if you used the singular folder name
import { requireAuth } from "../../middleware/auth.middleware.js";
import { validateBody } from "../../middleware/validate.middleware.js";
import { saveProfileSchema, manualTargetSchema } from "./profile.schema.js";
import {
    getMeHandler,
    getProfileHandler,
    saveProfileHandler,
    getTargetsHandler,
    setManualTargetsHandler,
} from "./profile.controller.js";
// `: Router` tells TS the type of this Express router so strict mode stays happy.
export const profileRouter: Router = Router();

// `router.use(requireAuth)` protects GET /me AND every future /me/* route
// (so we don't have to remember to add it to each route one by one).
profileRouter.use(requireAuth);

// Full URL once mounted in app.ts: GET /api/v1/me
profileRouter.get("/", getMeHandler);

profileRouter.get("/profile", getProfileHandler);

profileRouter.put("/profile", validateBody(saveProfileSchema), saveProfileHandler);

profileRouter.get("/targets", getTargetsHandler);

profileRouter.put("/targets", validateBody(manualTargetSchema), setManualTargetsHandler);