// `import type` tells TS these imports are only for type-checking
// and get removed completely when compiled to JavaScript.
import type { Request, Response, NextFunction } from "express";
import { AppError } from "../../utils/AppError.js";
import {
    getMe,
    getProfile,
    saveProfile,
    getCurrentTargets,
    setManualTargets,
} from "./profile.service.js";
import type { SaveProfileInput, ManualTargetInput } from "./profile.schema.js";

export async function getMeHandler(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        // At runtime, `requireAuth` sets `req.userId` before this handler runs.
        // This `if` check also proves to TypeScript that `req.userId` is not `undefined`.
        if (!req.userId) {
            throw new AppError(401, "UNAUTHORIZED", "Authentication required");
        }

        const user = await getMe(req.userId);

        // Matches the `{ user: { ... } }` shape from signup and login
        res.status(200).json({ user });
    } catch (err) {
        // Passes any error straight to the global error handler in app.ts
        next(err);
    }
}
export async function getProfileHandler(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        if (!req.userId) {
            throw new AppError(401, "UNAUTHORIZED", "Authentication required");
        }

        const profile = await getProfile(req.userId);
        res.status(200).json(profile);
    } catch (err) {
        next(err);
    }
}
export async function saveProfileHandler(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        if (!req.userId) {
            throw new AppError(401, "UNAUTHORIZED", "Authentication required");
        }

        // Safe cast because `validateBody(saveProfileSchema)` ran right before this handler
        const result = await saveProfile(req.userId, req.body as SaveProfileInput);
        res.status(200).json(result);
    } catch (err) {
        next(err);
    }
}

export async function getTargetsHandler(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        if (!req.userId) {
            throw new AppError(401, "UNAUTHORIZED", "Authentication required");
        }

        const result = await getCurrentTargets(req.userId);
        res.status(200).json(result);
    } catch (err) {
        next(err);
    }
}

export async function setManualTargetsHandler(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        if (!req.userId) {
            throw new AppError(401, "UNAUTHORIZED", "Authentication required");
        }

        const result = await setManualTargets(
            req.userId,
            req.body as ManualTargetInput
        );
        res.status(200).json(result);
    } catch (err) {
        next(err);
    }
}