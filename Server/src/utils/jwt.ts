import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { env } from "../constants.js";

// `interface` defines the exact shape of the object we encode inside our JWT
export interface AccessTokenPayload {
    sub: string; // Standard JWT claim ("subject") — holds `user.id`
}

export function signAccessToken(userId: string): string {
    const payload: AccessTokenPayload = { sub: userId };

    // Passing `15 * 60` (900 seconds) avoids strict TypeScript string-literal conflicts on `expiresIn`
    return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
        expiresIn: 15 * 60,
    });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
    // `jwt.verify` returns `string | jwt.JwtPayload` because JWTs can theoretically be plain strings
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);

    // Type Guard: prove to TypeScript that `decoded` is an object containing a string `sub`
    if (typeof decoded === "string" || typeof decoded.sub !== "string") {
        throw new Error("Invalid access token payload");
    }

    return { sub: decoded.sub };
}

// Generates a cryptographically random 64-character hex string to use as the raw refresh token
export function generateRefreshToken(): string {
    return crypto.randomBytes(32).toString("hex");
}

// Creates a one-way SHA-256 hash so we never store raw refresh tokens in PostgreSQL
export function hashToken(rawToken: string): string {
    return crypto.createHash("sha256").update(rawToken).digest("hex");
}