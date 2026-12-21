import { Router } from "express";
// Swap `middlewares` to `middleware` if your folder name is singular
import { requireAuth } from "../../middleware/auth.middleware.js";
import { getDashboardSummaryHandler } from "./dashboard.controller.js";

export const dashboardRouter: Router = Router();

dashboardRouter.use(requireAuth);

// Full URL once mounted in app.ts:
// GET /api/v1/dashboard/summary?date=2026-12-22
dashboardRouter.get("/summary", getDashboardSummaryHandler);