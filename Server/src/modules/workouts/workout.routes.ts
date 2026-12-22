import { Router } from "express";
// Swap `middlewares` to `middleware` if your folder name is singular
import { requireAuth } from "../../middleware/auth.middleware.js";
import { validateBody } from "../../middleware/validate.middleware.js";
import {
    createWorkoutSchema,
    updateWorkoutSchema,
} from "./workout.schema.js";
import {
    getWorkoutsHandler,
    createWorkoutHandler,
    getWorkoutByIdHandler,
    updateWorkoutHandler,
    deleteWorkoutHandler,
} from "./workout.controller.js";

export const workoutsRouter: Router = Router();

// Protects all /workouts routes
workoutsRouter.use(requireAuth);

// Full URLs once mounted in app.ts:
// GET    /api/v1/workouts?from=2026-12-01&to=2026-12-23
// POST   /api/v1/workouts
// GET    /api/v1/workouts/:id
// PATCH  /api/v1/workouts/:id
// DELETE /api/v1/workouts/:id
workoutsRouter.get("/", getWorkoutsHandler);
workoutsRouter.post("/", validateBody(createWorkoutSchema), createWorkoutHandler);
workoutsRouter.get("/:id", getWorkoutByIdHandler);
workoutsRouter.patch(
    "/:id",
    validateBody(updateWorkoutSchema),
    updateWorkoutHandler
);
workoutsRouter.delete("/:id", deleteWorkoutHandler);