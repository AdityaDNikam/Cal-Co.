import type { Request, Response, NextFunction } from "express";
import { verifyAccessToken } from "../utils/jwt.js";
import { AppError } from "../utils/AppError.js";

export function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;

  // Guard clause: header must exist and start with "Bearer "
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next(
      new AppError(401, "UNAUTHORIZED", "Missing or invalid authorization header")
    );
  }

  // `slice(7)` strips the 7-character prefix "Bearer "
  const token = authHeader.slice(7).trim();

  try {
    // Throws if the token is expired, tampered with, or signed with the wrong secret
    const payload = verifyAccessToken(token);
    req.userId = payload.sub; // Allowed because of `src/types/express.d.ts`
    next();
  } catch {
    next(new AppError(401, "UNAUTHORIZED", "Invalid or expired access token"));
  }
}