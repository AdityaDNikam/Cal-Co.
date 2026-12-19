import { prisma } from "../../db/prisma.js";
import { AppError } from "../../utils/AppError.js";
// Importing Prisma's generated enum objects so we can map "A+" -> BloodGroup.A_POS
import { BloodGroup, ExperienceLevel, TargetSource } from "@prisma/client";
import { calculateAge, calculateDailyTargets } from "./target.calculator.js";
import type { SaveProfileInput, ManualTargetInput } from "./profile.schema.js";

// `(userId: string)` tells TS this function expects text.
// We skipped writing a return type — TS figures it out automatically from `return { ... }`.
export async function getMe(userId: string) {
    // `findUnique` fetches one row using a unique column (`id` is the primary key).
    // Mongoose equivalent: User.findById(userId).select("username email ...")
    const user = await prisma.user.findUnique({
        where: { id: userId },
        // `select` chooses the exact columns Postgres sends back.
        // Because `passwordHash` is not listed here, it never leaves the database.
        select: {
            id: true,
            username: true,
            email: true,
            timezone: true,
            createdAt: true,

            // Nested `select` works like a lightweight SQL LEFT JOIN.
            // We only pull the ID column from each related table just to check if a row exists.
            profile: { select: { userId: true } },
            medicalProfile: { select: { userId: true } },
            fitnessProfile: { select: { userId: true } },

            // For a 1-to-many relation (`goals`), Prisma lets you filter right inside `select`.
            goals: {
                where: { isActive: true },
                select: { id: true },


            },
        },
    });

    // Safety check: valid token, but the user row was deleted from Postgres
    if (!user) {
        throw new AppError(404, "NOT_FOUND", "User not found");
    }


    // `profile`, `medicalProfile`, and `fitnessProfile` are either an object or `null`.
    // `goals` is always an array (empty `[]` if no active goal exists).
    const isProfileComplete =
        user.profile !== null &&
        user.medicalProfile !== null &&
        user.fitnessProfile !== null &&
        user.goals.length > 0;

    return {
        id: user.id,
        username: user.username,
        email: user.email,
        timezone: user.timezone,
        createdAt: user.createdAt,
        profileCompletion: isProfileComplete ? 100 : 40,
    };
}

// Plain lookup objects to turn Prisma's TS enum names back into the API codes
// the frontend expects ("A_POS" -> "A+", "exp_1_3" -> "1_3").
const BLOOD_GROUP_TO_API = {
    A_POS: "A+",
    A_NEG: "A-",
    B_POS: "B+",
    B_NEG: "B-",
    AB_POS: "AB+",
    AB_NEG: "AB-",
    O_POS: "O+",
    O_NEG: "O-",
};

const EXPERIENCE_TO_API = {
    lt_1: "lt_1",
    exp_1_3: "1_3",
    exp_3_5: "3_5",
    exp_5_10: "5_10",
    gt_10: "gt_10",
};

export async function getProfile(userId: string) {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
            // Setting a relation to `true` inside `select` fetches all columns of that table
            profile: true,
            medicalProfile: true,
            fitnessProfile: true,

            // Only grab the single active goal row
            goals: {
                where: { isActive: true },
                take: 1,
            },

            // `weightKg` lives in `body_weights`, not `profiles` — pull the latest date first
            bodyWeights: {
                orderBy: { measuredOn: "desc" },
                take: 1,
            },
        },
    });

    if (!user) {
        throw new AppError(404, "NOT_FOUND", "User not found");
    }

    // First item from each array (will be `undefined` when the user has no row yet)
    const activeGoal = user.goals[0];
    const latestWeight = user.bodyWeights[0];

    // Grouped into the same 4 sections that `PUT /me/profile` accepts.
    // Empty sections return `null` instead of throwing 404.
    return {
        personal: user.profile
            ? {
                firstName: user.profile.firstName,
                lastName: user.profile.lastName,
                // Prisma returns `@db.Date` as a JS Date at UTC midnight;
                // slicing the ISO string gives the clean "YYYY-MM-DD" format
                dateOfBirth: user.profile.dateOfBirth.toISOString().slice(0, 10),
                gender: user.profile.gender,
                occupation: user.profile.occupation,
                // Postgres DECIMAL comes back as a Prisma Decimal object -> convert to JS number
                heightCm: Number(user.profile.heightCm),
                weightKg: latestWeight ? Number(latestWeight.weightKg) : null,
            }
            : null,

        medical: user.medicalProfile
            ? {
                bloodGroup: user.medicalProfile.bloodGroup
                    ? BLOOD_GROUP_TO_API[user.medicalProfile.bloodGroup]
                    : null,
                conditions: user.medicalProfile.conditions,
                otherCondition: user.medicalProfile.otherCondition,
                // DB column is `notes`, API key is `note` (`?? ""` turns null into empty string)
                note: user.medicalProfile.notes ?? "",
                // DB column `consent_at` is NOT NULL, so any saved medical row has consent
                consent: true,
            }
            : null,

        fitness: user.fitnessProfile
            ? {
                experience: EXPERIENCE_TO_API[user.fitnessProfile.experience],
                exerciseForm: user.fitnessProfile.exerciseForm,
                preferredWorkout: user.fitnessProfile.preferredWorkout,
                daysPerWeek: user.fitnessProfile.daysPerWeek,
                minutesPerDay: user.fitnessProfile.minutesPerDay,
            }
            : null,

        goal: activeGoal
            ? {
                type: activeGoal.goalType,
                description: activeGoal.description,
            }
            : null,
    };
}
// Reverse lookup maps: API JSON string -> Prisma TS enum value
const API_TO_BLOOD_GROUP = {
    "A+": BloodGroup.A_POS,
    "A-": BloodGroup.A_NEG,
    "B+": BloodGroup.B_POS,
    "B-": BloodGroup.B_NEG,
    "AB+": BloodGroup.AB_POS,
    "AB-": BloodGroup.AB_NEG,
    "O+": BloodGroup.O_POS,
    "O-": BloodGroup.O_NEG,
};

const API_TO_EXPERIENCE = {
    lt_1: ExperienceLevel.lt_1,
    "1_3": ExperienceLevel.exp_1_3,
    "3_5": ExperienceLevel.exp_3_5,
    "5_10": ExperienceLevel.exp_5_10,
    gt_10: ExperienceLevel.gt_10,
};

// Gets "today" in the user's own timezone (e.g., "Asia/Kolkata") as a Date at UTC midnight
// so Postgres `@db.Date` stores the exact local calendar date without shifting by a day.
function getLocalTodayDate(timezone: string): Date {
    // "en-CA" locale outputs ISO date order: "YYYY-MM-DD"
    const localDateStr = new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(new Date());

    return new Date(`${localDateStr}T00:00:00.000Z`);
}

export async function saveProfile(userId: string, input: SaveProfileInput) {
    // Step 4: Verify the user exists and grab their timezone
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, timezone: true },
    });

    if (!user) {
        throw new AppError(404, "NOT_FOUND", "User not found");
    }

    // Prepare values before opening the DB transaction
    const dobDate = new Date(`${input.personal.dateOfBirth}T00:00:00.000Z`);
    const todayLocalDate = getLocalTodayDate(user.timezone);

    const mappedBloodGroup = input.medical.bloodGroup
        ? API_TO_BLOOD_GROUP[input.medical.bloodGroup]
        : null;
    const mappedExperience = API_TO_EXPERIENCE[input.fitness.experience];
    const nextGoalDescription = input.goal.description ?? null;

    // Step 5: Interactive Transaction — all 5 tables succeed together or roll back together.
    // `tx` is a temporary Prisma client locked inside this single database transaction.
    await prisma.$transaction(async (tx) => {
        // 5a. `upsert` = "UPDATE if row with `where` exists, otherwise CREATE it"
        await tx.profile.upsert({
            where: { userId },
            create: {
                userId,
                firstName: input.personal.firstName,
                lastName: input.personal.lastName,
                dateOfBirth: dobDate,
                gender: input.personal.gender,
                heightCm: input.personal.heightCm,
                occupation: input.personal.occupation ?? null,
            },
            update: {
                firstName: input.personal.firstName,
                lastName: input.personal.lastName,
                dateOfBirth: dobDate,
                gender: input.personal.gender,
                heightCm: input.personal.heightCm,
                occupation: input.personal.occupation ?? null,
            },
        });

        // 5b. Medical profile (`note` in API maps to `notes` column in DB)
        await tx.medicalProfile.upsert({
            where: { userId },
            create: {
                userId,
                bloodGroup: mappedBloodGroup,
                conditions: input.medical.conditions,
                otherCondition: input.medical.otherCondition ?? null,
                notes: input.medical.note ?? null,
                consentAt: new Date(),
            },
            update: {
                bloodGroup: mappedBloodGroup,
                conditions: input.medical.conditions,
                otherCondition: input.medical.otherCondition ?? null,
                notes: input.medical.note ?? null,
                consentAt: new Date(),
            },
        });

        // 5c. Fitness profile
        await tx.fitnessProfile.upsert({
            where: { userId },
            create: {
                userId,
                experience: mappedExperience,
                exerciseForm: input.fitness.exerciseForm,
                preferredWorkout: input.fitness.preferredWorkout,
                daysPerWeek: input.fitness.daysPerWeek,
                minutesPerDay: input.fitness.minutesPerDay,
            },
            update: {
                experience: mappedExperience,
                exerciseForm: input.fitness.exerciseForm,
                preferredWorkout: input.fitness.preferredWorkout,
                daysPerWeek: input.fitness.daysPerWeek,
                minutesPerDay: input.fitness.minutesPerDay,
            },
        });

        // 5d. Today's body weight.
        // Because BodyWeight has a composite PK `@@id([userId, measuredOn])`, Prisma
        // auto-names the lookup selector `userId_measuredOn` by joining both fields with `_`.
        await tx.bodyWeight.upsert({
            where: {
                userId_measuredOn: {
                    userId,
                    measuredOn: todayLocalDate,
                },
            },
            create: {
                userId,
                measuredOn: todayLocalDate,
                weightKg: input.personal.weightKg,
            },
            update: {
                weightKg: input.personal.weightKg,
            },
        });

        // 5e. Goal history (keeps old goals while enforcing only ONE active goal)
        const currentGoal = await tx.goal.findFirst({
            where: { userId, isActive: true },
        });

        if (!currentGoal) {
            await tx.goal.create({
                data: {
                    userId,
                    goalType: input.goal.type,
                    description: nextGoalDescription,
                    isActive: true,
                },
            });
        } else if (
            currentGoal.goalType !== input.goal.type ||
            currentGoal.description !== nextGoalDescription
        ) {
            // IMPORTANT ORDER: deactivate the old goal FIRST so Postgres's `one_active_goal`
            // partial unique index is never violated when inserting the new active goal.
            await tx.goal.update({
                where: { id: currentGoal.id },
                data: { isActive: false },
            });

            await tx.goal.create({
                data: {
                    userId,
                    goalType: input.goal.type,
                    description: nextGoalDescription,
                    isActive: true,
                },
            });
        }

        // 5f. Recalculate today's targets unless the user set manual targets.
        const latestTarget = await tx.dailyTarget.findFirst({
            where: { userId },
            orderBy: { effectiveFrom: "desc" },
        });

        // `?.` (optional chaining) avoids crashing if `latestTarget` is null (first save)
        const isManualOverride = latestTarget?.source === TargetSource.manual;

        if (!isManualOverride) {
            const computed = calculateDailyTargets({
                dateOfBirth: dobDate,
                todayDate: todayLocalDate,
                gender: input.personal.gender,
                heightCm: input.personal.heightCm,
                weightKg: input.personal.weightKg,
                daysPerWeek: input.fitness.daysPerWeek,
                goalType: input.goal.type,
            });

            // Only save when `computed` is not null (skips users under 18)
            if (computed) {
                // Composite PK `@@id([userId, effectiveFrom])` -> Prisma selector `userId_effectiveFrom`
                await tx.dailyTarget.upsert({
                    where: {
                        userId_effectiveFrom: {
                            userId,
                            effectiveFrom: todayLocalDate,
                        },
                    },
                    create: {
                        userId,
                        effectiveFrom: todayLocalDate,
                        calories: computed.calories,
                        proteinG: computed.proteinG,
                        carbsG: computed.carbsG,
                        fatG: computed.fatG,
                        waterMl: computed.waterMl,
                        source: TargetSource.computed,
                    },
                    update: {
                        calories: computed.calories,
                        proteinG: computed.proteinG,
                        carbsG: computed.carbsG,
                        fatG: computed.fatG,
                        waterMl: computed.waterMl,
                        source: TargetSource.computed,
                    },
                });
            }
        }
    });

    // Step 6: Re-fetch the saved data from Postgres using our existing Step 5B function
    const updatedProfile = await getProfile(userId);

    return {
        profileCompletion: 100,
        ...updatedProfile,
    };
}
// Checks whether the user listed any medical condition so the UI can show a doctor-check note
function getMedicalNote(
    medicalProfile: { conditions: string[]; otherCondition: string | null } | null
) {
    if (!medicalProfile) {
        return null;
    }

    const hasOtherCondition = (medicalProfile.otherCondition ?? "").trim().length > 0;
    if (medicalProfile.conditions.length > 0 || hasOtherCondition) {
        return "Please confirm these targets with a doctor because you listed a medical condition.";
    }

    return null;
}

export async function getCurrentTargets(userId: string) {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
            timezone: true,
            profile: { select: { dateOfBirth: true } },
            medicalProfile: {
                select: { conditions: true, otherCondition: true },
            },
            // Pull only the most recent effective date
            dailyTargets: {
                orderBy: { effectiveFrom: "desc" },
                take: 1,
            },
        },
    });

    if (!user) {
        throw new AppError(404, "NOT_FOUND", "User not found");
    }

    const medicalNote = getMedicalNote(user.medicalProfile);
    const latestTarget = user.dailyTargets[0];

    if (!latestTarget) {
        const todayLocalDate = getLocalTodayDate(user.timezone);
        const isUnder18 =
            user.profile !== null &&
            calculateAge(user.profile.dateOfBirth, todayLocalDate) < 18;

        let message = "Complete your profile first to generate daily targets.";
        if (isUnder18) {
            message =
                "Automatic targets are only calculated for ages 18 and over. You can set targets manually using PUT /me/targets.";
        } else if (user.profile !== null) {
            message = "No targets saved yet. Save your profile or set targets manually.";
        }

        return {
            targets: null,
            message,
            medicalNote,
        };
    }

    return {
        targets: {
            effectiveFrom: latestTarget.effectiveFrom.toISOString().slice(0, 10),
            calories: latestTarget.calories,
            proteinG: latestTarget.proteinG,
            carbsG: latestTarget.carbsG,
            fatG: latestTarget.fatG,
            waterMl: latestTarget.waterMl,
            source: latestTarget.source,
        },
        medicalNote,
    };
}

export async function setManualTargets(
    userId: string,
    input: ManualTargetInput
) {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
            id: true,
            timezone: true,
            medicalProfile: {
                select: { conditions: true, otherCondition: true },
            },
        },
    });

    if (!user) {
        throw new AppError(404, "NOT_FOUND", "User not found");
    }

    const todayLocalDate = getLocalTodayDate(user.timezone);

    const saved = await prisma.dailyTarget.upsert({
        where: {
            userId_effectiveFrom: {
                userId,
                effectiveFrom: todayLocalDate,
            },
        },
        create: {
            userId,
            effectiveFrom: todayLocalDate,
            calories: input.calories,
            proteinG: input.proteinG,
            carbsG: input.carbsG,
            fatG: input.fatG,
            waterMl: input.waterMl,
            source: TargetSource.manual,
        },
        update: {
            calories: input.calories,
            proteinG: input.proteinG,
            carbsG: input.carbsG,
            fatG: input.fatG,
            waterMl: input.waterMl,
            source: TargetSource.manual,
        },
    });

    return {
        targets: {
            effectiveFrom: saved.effectiveFrom.toISOString().slice(0, 10),
            calories: saved.calories,
            proteinG: saved.proteinG,
            carbsG: saved.carbsG,
            fatG: saved.fatG,
            waterMl: saved.waterMl,
            source: saved.source,
        },
        medicalNote: getMedicalNote(user.medicalProfile),
    };
}

