import { Router } from "express";
// Swap `middlewares` to `middleware` if your folder is singular
import { requireAuth } from "../../middleware/auth.middleware.js";
import { validateBody } from "../../middleware/validate.middleware.js";
import { createFoodLogSchema, updateFoodLogSchema } from "./foodLogs.schema.js";
import {
    getFoodLogsHandler,
    createFoodLogHandler,
    updateFoodLogHandler,
    deleteFoodLogHandler,
} from "./foodLogs.controller.js";

export const foodLogsRouter: Router = Router();

// Protects all /food-logs endpoints
foodLogsRouter.use(requireAuth);

// Full URLs once mounted in app.ts:
// GET    /api/v1/food-logs?date=2026-12-22
// POST   /api/v1/food-logs
// PATCH  /api/v1/food-logs/:id
// DELETE /api/v1/food-logs/:id
foodLogsRouter.get("/", getFoodLogsHandler);
foodLogsRouter.post("/", validateBody(createFoodLogSchema), createFoodLogHandler);
foodLogsRouter.patch("/:id", validateBody(updateFoodLogSchema), updateFoodLogHandler);
foodLogsRouter.delete("/:id", deleteFoodLogHandler);