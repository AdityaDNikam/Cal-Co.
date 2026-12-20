import { Router } from "express";
// Swap `middlewares` to `middleware` if your folder name is singular
import { requireAuth } from "../../middleware/auth.middleware.js";
import { validateBody } from "../../middleware/validate.middleware.js";
import { createFoodSchema } from "./foods.schema.js";
import { searchFoodsHandler, createFoodHandler } from "./foods.controller.js";

export const foodsRouter: Router = Router();

// Protects both GET /foods and POST /foods
foodsRouter.use(requireAuth);

// Full URLs once mounted in app.ts:
// GET  /api/v1/foods?q=pan
// POST /api/v1/foods
foodsRouter.get("/", searchFoodsHandler);
foodsRouter.post("/", validateBody(createFoodSchema), createFoodHandler);