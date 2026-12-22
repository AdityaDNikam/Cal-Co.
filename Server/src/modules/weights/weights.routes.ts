import { Router } from "express";
// Swap `middlewares` to `middleware` if your folder name is singular
import { requireAuth } from "../../middleware/auth.middleware.js";
import { validateBody } from "../../middleware/validate.middleware.js";
import { upsertWeightSchema } from "./weights.schema.js";
import {
    getWeightsHandler,
    upsertWeightHandler,
} from "./weights.controller.js";

export const weightsRouter: Router = Router();

// Protects both GET /weights and PUT /weights/:date
weightsRouter.use(requireAuth);

// Full URLs once mounted in app.ts:
// GET /api/v1/weights?from=2026-12-01&to=2026-12-22
// PUT /api/v1/weights/2026-12-22
weightsRouter.get("/", getWeightsHandler);
weightsRouter.put(
    "/:date",
    validateBody(upsertWeightSchema),
    upsertWeightHandler
);