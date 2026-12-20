-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- CreateEnum
CREATE TYPE "MealType" AS ENUM ('breakfast', 'lunch', 'dinner', 'snack');

-- CreateEnum
CREATE TYPE "FoodLogSource" AS ENUM ('manual', 'ai');

-- CreateTable
CREATE TABLE "foods" (
    "id" UUID NOT NULL,
    "created_by" UUID,
    "name" TEXT NOT NULL,
    "serving_g" DECIMAL(7,2),
    "kcal_100g" DECIMAL(7,2) NOT NULL,
    "protein_100g" DECIMAL(6,2) NOT NULL,
    "carbs_100g" DECIMAL(6,2) NOT NULL,
    "fat_100g" DECIMAL(6,2) NOT NULL,

    CONSTRAINT "foods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "food_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "food_id" UUID,
    "name" TEXT NOT NULL,
    "meal_type" "MealType" NOT NULL,
    "logged_on" DATE NOT NULL,
    "quantity_g" DECIMAL(7,2),
    "calories" DECIMAL(7,2) NOT NULL,
    "protein_g" DECIMAL(6,2) NOT NULL,
    "carbs_g" DECIMAL(6,2) NOT NULL,
    "fat_g" DECIMAL(6,2) NOT NULL,
    "source" "FoodLogSource" NOT NULL DEFAULT 'manual',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "food_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "water_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "logged_on" DATE NOT NULL,
    "amount_ml" INTEGER NOT NULL,

    CONSTRAINT "water_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "foods_name_trgm" ON "foods" USING GIN ("name" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "food_logs_user_id_logged_on_idx" ON "food_logs"("user_id", "logged_on");

-- CreateIndex
CREATE INDEX "water_logs_user_id_logged_on_idx" ON "water_logs"("user_id", "logged_on");

-- AddForeignKey
ALTER TABLE "foods" ADD CONSTRAINT "foods_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "food_logs" ADD CONSTRAINT "food_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "food_logs" ADD CONSTRAINT "food_logs_food_id_fkey" FOREIGN KEY ("food_id") REFERENCES "foods"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "water_logs" ADD CONSTRAINT "water_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "foods"
  ADD CONSTRAINT "foods_kcal_100g_check" CHECK ("kcal_100g" >= 0),
  ADD CONSTRAINT "foods_protein_100g_check" CHECK ("protein_100g" >= 0),
  ADD CONSTRAINT "foods_carbs_100g_check" CHECK ("carbs_100g" >= 0),
  ADD CONSTRAINT "foods_fat_100g_check" CHECK ("fat_100g" >= 0);

ALTER TABLE "food_logs"
  ADD CONSTRAINT "food_logs_calories_check" CHECK ("calories" >= 0),
  ADD CONSTRAINT "food_logs_protein_g_check" CHECK ("protein_g" >= 0),
  ADD CONSTRAINT "food_logs_carbs_g_check" CHECK ("carbs_g" >= 0),
  ADD CONSTRAINT "food_logs_fat_g_check" CHECK ("fat_g" >= 0);

ALTER TABLE "water_logs"
  ADD CONSTRAINT "water_logs_amount_ml_check" CHECK ("amount_ml" > 0);
