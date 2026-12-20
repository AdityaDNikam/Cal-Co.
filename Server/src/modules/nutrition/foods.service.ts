// `import type { Food }` imports Prisma's auto-generated TS type for one row of the `foods` table
// (erased when compiled to JS).
import type { Food } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import type { CreateFoodInput } from "./foods.schema.js";

// Formats a raw Prisma row into clean JSON.
// Postgres DECIMAL columns come back as Decimal objects (which JSON turns into strings),
// so `Number(...)` converts them into real JS numbers.
function formatFood(food: Food) {
  return {
    id: food.id,
    name: food.name,
    servingG: food.servingG !== null ? Number(food.servingG) : null,
    kcal100g: Number(food.kcal100g),
    protein100g: Number(food.protein100g),
    carbs100g: Number(food.carbs100g),
    fat100g: Number(food.fat100g),
    // Useful for the frontend to badge user-created items vs. shared catalogue foods
    isCustom: food.createdBy !== null,
  };
}

export async function searchFoods(userId: string, query: string) {
  // Visibility rule: shared foods (`createdBy: null`) OR this user's own custom foods
  const visibilityFilter = {
    OR: [{ createdBy: null }, { createdBy: userId }],
  };

  const foods = await prisma.food.findMany({
    where: query
      ? {
          AND: [
            visibilityFilter,
            // Prisma compiles `contains` + `mode: "insensitive"` into parameterized SQL `ILIKE '%query%'`.
            // Postgres can speed this up using the `foods_name_trgm` GIN index we created in Step 6.
            { name: { contains: query, mode: "insensitive" } },
          ],
        }
      : visibilityFilter,
    orderBy: { name: "asc" },
    take: 25, // Keeps search responses small as the table grows
  });

  return foods.map(formatFood);
}

export async function createCustomFood(userId: string, input: CreateFoodInput) {
  const food = await prisma.food.create({
    data: {
      // Comes strictly from the verified JWT — never from `req.body`
      createdBy: userId,
      name: input.name,
      // `?? null` turns `undefined` (omitted field) into SQL NULL
      servingG: input.servingG ?? null,
      kcal100g: input.kcal100g,
      protein100g: input.protein100g,
      carbs100g: input.carbs100g,
      fat100g: input.fat100g,
    },
  });

  return formatFood(food);
}