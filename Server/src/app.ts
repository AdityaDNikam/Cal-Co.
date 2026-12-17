import express from "express";
import type { Express, Request, Response, NextFunction } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { API_PREFIX, env } from "./constants.js";

export const app: Express = express();

// 1. Core Middlewares
app.use(
  cors({
    origin: env.CLIENT_ORIGIN,
    credentials: true, // Required for httpOnly refresh token cookies
  })
);
app.use(express.json({ limit: "16kb" }));
app.use(cookieParser());

// 2. Health Check Route
app.get(`${API_PREFIX}/health`, (_req: Request, res: Response) => {
  res.status(200).json({
    status: "ok",
    service: "calco-api",
    timestamp: new Date().toISOString(),
  });
});

// 3. 404 Handler for Unknown Routes
app.use((_req: Request, res: Response) => {
  res.status(404).json({
    error: {
      code: "NOT_FOUND",
      message: "Route not found",
      details: {},
    },
  });
});

// 4. Global Error Handler (Matches Cal.Co's standard error shape)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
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