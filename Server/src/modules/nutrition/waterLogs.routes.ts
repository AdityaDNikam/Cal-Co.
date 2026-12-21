import { Router } from "express";
// Swap `middlewares` to `middleware` if your folder name is singular
import { requireAuth } from "../../middleware/auth.middleware.js";
import { validateBody } from "../../middleware/validate.middleware.js";
import { createWaterLogSchema } from "./waterLogs.schema.js";
import {
    addWaterLogHandler,
    deleteWaterLogHandler,
} from "./waterLogs.controller.js";

export const waterLogsRouter: Router = Router();

// Protects both POST /water-logs and DELETE /water-logs/:id
waterLogsRouter.use(requireAuth);

// Full URLs once mounted in app.ts:
// POST   /api/v1/water-logs
// DELETE /api/v1/water-logs/:id
waterLogsRouter.post("/", validateBody(createWaterLogSchema), addWaterLogHandler);
waterLogsRouter.delete("/:id", deleteWaterLogHandler);