-- CreateTable
CREATE TABLE "workouts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "performed_on" DATE NOT NULL,
    "title" TEXT NOT NULL,
    "duration_min" INTEGER,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workouts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workout_sets" (
    "id" UUID NOT NULL,
    "workout_id" UUID NOT NULL,
    "exercise_name" TEXT NOT NULL,
    "set_order" INTEGER NOT NULL,
    "reps" INTEGER NOT NULL,
    "weight_kg" DECIMAL(6,2),

    CONSTRAINT "workout_sets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "workouts_user_id_performed_on_idx" ON "workouts"("user_id", "performed_on");

-- CreateIndex
CREATE INDEX "workout_sets_workout_id_set_order_idx" ON "workout_sets"("workout_id", "set_order");

-- AddForeignKey
ALTER TABLE "workouts" ADD CONSTRAINT "workouts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workout_sets" ADD CONSTRAINT "workout_sets_workout_id_fkey" FOREIGN KEY ("workout_id") REFERENCES "workouts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "workouts"
  ADD CONSTRAINT "workouts_duration_min_check" CHECK ("duration_min" IS NULL OR "duration_min" > 0);

ALTER TABLE "workout_sets"
  ADD CONSTRAINT "workout_sets_set_order_check" CHECK ("set_order" > 0),
  ADD CONSTRAINT "workout_sets_reps_check" CHECK ("reps" > 0),
  ADD CONSTRAINT "workout_sets_weight_kg_check" CHECK ("weight_kg" IS NULL OR "weight_kg" >= 0);