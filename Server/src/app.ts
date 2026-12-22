import express from "express";
import type { Express, Request, Response, NextFunction } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { API_PREFIX, env } from "./constants.js";
import { AppError } from "./utils/AppError.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { profileRouter } from "./modules/profile/profile.routes.js";
import { foodsRouter } from "./modules/nutrition/foods.routes.js";
import { foodLogsRouter } from "./modules/nutrition/foodLogs.routes.js";
import { waterLogsRouter } from "./modules/nutrition/waterLogs.routes.js";
import { dashboardRouter } from "./modules/dashboard/dashboard.routes.js";
import { weightsRouter } from "./modules/weights/weights.routes.js";
import { workoutsRouter } from "./modules/workouts/workout.routes.js";

export const app: Express = express();

// 1. Core Middlewares
app.use(
  cors({
    origin: env.CLIENT_ORIGIN,
    credentials: true,
  })
);
app.use(express.json({ limit: "16kb" }));
app.use(cookieParser());

// 2. Health Check
app.get(`${API_PREFIX}/health`, (_req: Request, res: Response) => {
  res.status(200).json({
    status: "ok",
    service: "calco-api",
    timestamp: new Date().toISOString(),
  });
});

// 3. Feature Routes
app.use(`${API_PREFIX}/auth`, authRouter);
app.use(`${API_PREFIX}/me`, profileRouter);
app.use(`${API_PREFIX}/foods`, foodsRouter);
app.use(`${API_PREFIX}/food-logs`, foodLogsRouter);
app.use(`${API_PREFIX}/water-logs`, waterLogsRouter);
app.use(`${API_PREFIX}/dashboard`, dashboardRouter);
app.use(`${API_PREFIX}/weights`, weightsRouter);
app.use(`${API_PREFIX}/workouts`, workoutsRouter);

// 4. 404 Handler for Unknown Routes
app.use((_req: Request, res: Response) => {
  res.status(404).json({
    error: {
      code: "NOT_FOUND",
      message: "Route not found",
      details: {},
    },
  });
});

// 5. Global Error Handler (Matches Cal.Co's standard error shape)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  // Handle expected application errors (400, 401, 409, 429, etc.)
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
    return;
  }

  console.error("Unhandled error:", err);

  const message =
    err instanceof Error ? err.message : "An unexpected error occurred";

  res.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message,
      details: {},
    },
  });
});