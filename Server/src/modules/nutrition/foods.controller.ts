import type { Request, Response, NextFunction } from "express";
import { AppError } from "../../utils/AppError.js";
import { searchFoods, createCustomFood } from "./foods.service.js";
import type { CreateFoodInput } from "./foods.schema.js";

export async function searchFoodsHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.userId) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication required");
    }

    // In Express, `req.query.q` can be a string, string[], or undefined (e.g., if `?q=a&q=b`).
    // This `typeof` check narrows it safely to a plain trimmed string.
    const rawQ = req.query.q;
    const query = typeof rawQ === "string" ? rawQ.trim() : "";

    if (query.length > 100) {
      throw new AppError(400, "VALIDATION_ERROR", "Search query is too long", {
        q: ["Search query cannot exceed 100 characters"],
      });
    }

    const foods = await searchFoods(req.userId, query);
    res.status(200).json({ foods });
  } catch (err) {
    next(err);
  }
}

export async function createFoodHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.userId) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication required");
    }

    // Safe cast because `validateBody(createFoodSchema)` ran right before this handler
    const food = await createCustomFood(req.userId, req.body as CreateFoodInput);
    res.status(201).json({ food });
  } catch (err) {
    next(err);
  }
}