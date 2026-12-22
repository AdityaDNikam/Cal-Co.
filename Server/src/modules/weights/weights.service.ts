import { BodyWeight } from "@prisma/client";
import { prisma } from "../../db/prisma.js"
import { AppError } from "../../utils/AppError.js";
import {
    addDays,
    formatDateOnly,
    getLocalTodayDate,
    parseDateString,
} from "../../utils/date.js";
import type { UpsertWeightInput } from "./weights.schema.js";

function formatWeight(row: BodyWeight) {
    return {
        measuredOn: formatDateOnly(row.measuredOn),
        weightKg: Number(row.weightKg)
    }
}

function round2(value: number): number {
    return Math.round(value * 100) / 100
}

export async function getWeightHistory(
    userId: string,
    fromStr?: string,
    toStr?: string
) {
    let toDate: Date
    let fromDate: Date

    if (!fromStr || !toStr) {
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { timezone: true }
        })

        if (!user) {
            throw new AppError(404, "NOT_FOUND", "User not found")
        }

        const todayLocalDate = getLocalTodayDate(user.timezone)
        toDate = toStr ? parseDateString(toStr) : todayLocalDate

        fromDate = fromStr ? parseDateString(fromStr) : addDays(toDate, -29)
    } else {
        fromDate = parseDateString(fromStr)
        toDate = parseDateString(toStr)
    }

    if (fromDate > toDate) {
        throw new AppError(
            400,
            "VALIDATION_ERROR",
            "'from' date cannot be after 'to' date",
            {
                from: ["Must be on or before the 'to' date"],
            }
        );
    }

    const rows = await prisma.bodyWeight.findMany({
        where: {
            userId,
            measuredOn: {
                gte: fromDate,
                lte: toDate,
            },
        },
        // Ascending order makes line charts read naturally from oldest to newest
        orderBy: { measuredOn: "asc" },
    });

    return {
        from: formatDateOnly(fromDate),
        to: formatDateOnly(toDate),
        entries: rows.map(formatWeight),
    };
}

export async function upsertWeightForDate(
    userId: string,
    dateStr: string,
    input: UpsertWeightInput
) {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { timezone: true },
    });

    if (!user) {
        throw new AppError(404, "NOT_FOUND", "User not found");
    }

    const measuredOn = parseDateString(dateStr);
    const todayLocalDate = getLocalTodayDate(user.timezone);

    if (measuredOn > todayLocalDate) {
        throw new AppError(
            400,
            "VALIDATION_ERROR",
            "Cannot log weight for a future date",
            {
                date: ["Must be today or an earlier date"],
            }
        );
    }

    const weightKg = round2(input.weightKg);

    // `userId_measuredOn` is the selector Prisma generates from `@@id([userId, measuredOn])`.
    // `upsert` creates the row on first weigh-in for that date, or updates it on repeat calls.
    const saved = await prisma.bodyWeight.upsert({
        where: {
            userId_measuredOn: {
                userId,
                measuredOn,
            },
        },
        create: {
            userId,
            measuredOn,
            weightKg,
        },
        update: {
            weightKg,
        },
    });

    return formatWeight(saved);
}
