// `import type` pulls Prisma's enum union types ("male" | "female" | ...)
// just for compile-time checking — erased when compiled to JS.
import type { Gender, GoalType } from "@prisma/client";

// Plain TS interface describing the inputs our calculator needs.
interface TargetCalcInput {
  dateOfBirth: Date;
  todayDate: Date;
  gender: Gender;
  heightCm: number;
  weightKg: number;
  daysPerWeek: number;
  goalType: GoalType;
}

// Calculates exact age using UTC calendar parts so the server's own clock
// timezone never shifts the day forward or backward.
export function calculateAge(dateOfBirth: Date, todayDate: Date): number {
  let age = todayDate.getUTCFullYear() - dateOfBirth.getUTCFullYear();

  const monthDiff = todayDate.getUTCMonth() - dateOfBirth.getUTCMonth();
  const dayDiff = todayDate.getUTCDate() - dateOfBirth.getUTCDate();

  // If this year's birthday hasn't happened yet, subtract 1 year
  if (monthDiff < 0 || (monthDiff === 0 && dayDiff < 0)) {
    age -= 1;
  }

  return age;
}

export function calculateDailyTargets(input: TargetCalcInput) {
  const age = calculateAge(input.dateOfBirth, input.todayDate);

  // MVP rule: compute targets automatically only for users aged 18+
  if (age < 18) {
    return null;
  }

  // 1. BMR (Mifflin-St Jeor): 10*kg + 6.25*cm - 5*age + s
  let genderOffset = -78; // Default for non_binary / undisclosed
  if (input.gender === "male") {
    genderOffset = 5;
  } else if (input.gender === "female") {
    genderOffset = -161;
  }

  const bmr = 10 * input.weightKg + 6.25 * input.heightCm - 5 * age + genderOffset;

  // 2. Activity factor based on weekly training days
  let activityFactor = 1.725; // 6-7 days
  if (input.daysPerWeek <= 2) {
    activityFactor = 1.375; // 1-2 days
  } else if (input.daysPerWeek <= 5) {
    activityFactor = 1.55; // 3-5 days
  }

  const tdee = bmr * activityFactor;

  // 3. Goal adjustment (lose -15%, maintain 0%, gain +10%, performance +5%)
  let goalMultiplier = 1;
  if (input.goalType === "lose") {
    goalMultiplier = 0.85;
  } else if (input.goalType === "gain") {
    goalMultiplier = 1.1;
  } else if (input.goalType === "performance") {
    goalMultiplier = 1.05;
  }

  // Never drop calories below BMR; round because Postgres stores calories as Int
  const calories = Math.round(Math.max(bmr, tdee * goalMultiplier));

  // 4. Macros: protein 1.6g/kg to maintain or 1.8g/kg otherwise, fat 25% of kcal, carbs = rest
  const proteinPerKg = input.goalType === "maintain" ? 1.6 : 1.8;
  const proteinG = Math.round(input.weightKg * proteinPerKg);

  // Fat has 9 kcal/g; protein and carbs each have 4 kcal/g
  const fatG = Math.round((calories * 0.25) / 9);
  const remainingCalories = calories - proteinG * 4 - fatG * 4;
  const carbsG = Math.max(0, Math.round(remainingCalories / 4));

  // 5. Water: 35 ml per kg
  const waterMl = Math.round(input.weightKg * 35);

  return {
    calories,
    proteinG,
    carbsG,
    fatG,
    waterMl,
  };
}
