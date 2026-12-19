import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { REFRESH_TOKEN_DAYS } from "../../constants.js";
import { AppError } from "../../utils/AppError.js";
import { hashPassword, verifyPassword } from "../../utils/password.js";
import {
  generateRefreshToken,
  hashToken,
  signAccessToken,
} from "../../utils/jwt.js";
import type { LoginInput, SignupInput } from "./auth.schema.js";

const REFRESH_TOKEN_MS = REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000;

// Prisma's equivalent of Mongoose `.select("-passwordHash")`:
// explicitly whitelist columns to return. `as const` preserves exact `true` literal types
// so TypeScript knows `passwordHash` is NOT on the returned object.
const PUBLIC_USER_SELECT = {
  id: true,
  username: true,
  email: true,
  timezone: true,
  createdAt: true,
} as const;

export async function signup(input: SignupInput) {
  // 1. Pre-check for duplicate email or username.
  // Because `email` and `username` use Postgres `citext`, this lookup is case-insensitive.
  const existing = await prisma.user.findFirst({
    where: {
      OR: [{ email: input.email }, { username: input.username }],
    },
    select: { email: true, username: true },
  });

  if (existing) {
    const field =
      existing.email.toLowerCase() === input.email.toLowerCase()
        ? "Email"
        : "Username";
    throw new AppError(409, "CONFLICT", `${field} is already taken`);
  }

  // 2. Hash password explicitly (outside Postgres transaction so CPU-heavy argon2
  //    doesn't hold a database connection open)
  const passwordHash = await hashPassword(input.password);
  const rawRefreshToken = generateRefreshToken();
  const tokenHash = hashToken(rawRefreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_MS);

  try {
    // 3. Interactive Transaction: creates BOTH the user AND their first refresh token
    //    atomically. If either fails, Postgres rolls back both inserts automatically.
    //    `tx` is a temporary Prisma client scoped to this transaction.
    const user = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          username: input.username,
          email: input.email,
          passwordHash,
          timezone: input.timezone,
        },
        select: PUBLIC_USER_SELECT,
      });

      await tx.refreshToken.create({
        data: {
          userId: createdUser.id,
          tokenHash,
          expiresAt,
        },
      });

      return createdUser;
    });

    const accessToken = signAccessToken(user.id);

    return {
      user: { ...user, profileCompletion: 40 },
      accessToken,
      refreshToken: rawRefreshToken,
    };
  } catch (err) {
    // Race-condition safety net: catches P2002 (Unique Constraint Violation) if two
    // identical signup requests pass step 1 at the exact same millisecond.
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw new AppError(409, "CONFLICT", "Email or username is already taken");
    }
    throw err;
  }
}

export async function login(input: LoginInput) {
  // Fetch public fields PLUS `passwordHash` so we can verify the password
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    select: {
      ...PUBLIC_USER_SELECT,
      passwordHash: true,
    },
  });

  // Always return the same error message for wrong email vs. wrong password
  // so attackers can't probe which emails have accounts.
  if (!user) {
    throw new AppError(401, "UNAUTHORIZED", "Invalid email or password");
  }

  const isPasswordValid = await verifyPassword(user.passwordHash, input.password);
  if (!isPasswordValid) {
    throw new AppError(401, "UNAUTHORIZED", "Invalid email or password");
  }

  const rawRefreshToken = generateRefreshToken();
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(rawRefreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_MS),
    },
  });

  const accessToken = signAccessToken(user.id);

  // Object destructuring strips `passwordHash` out before sending `publicUser` back.
  // `_` marks the intentionally discarded variable so strict TS stays happy.
  const { passwordHash: _, ...publicUser } = user;

  return {
    user: publicUser,
    accessToken,
    refreshToken: rawRefreshToken,
  };
}

export async function refreshSession(rawRefreshToken: string) {
  const tokenHash = hashToken(rawRefreshToken);

  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash },
  });

  // Reject if unknown, already revoked, or past expiry timestamp
  if (!existing || existing.revokedAt !== null || existing.expiresAt <= new Date()) {
    throw new AppError(401, "UNAUTHORIZED", "Invalid or expired refresh token");
  }

  const newRawRefreshToken = generateRefreshToken();
  const newTokenHash = hashToken(newRawRefreshToken);
  const newExpiresAt = new Date(Date.now() + REFRESH_TOKEN_MS);

  // Refresh Token Rotation inside a transaction:
  // Marks the old token revoked AND inserts the new token together.
  await prisma.$transaction(async (tx) => {
    // Using `updateMany` with `revokedAt: null` guarantees only ONE concurrent request
    // can consume this token if two browser tabs hit /refresh at the same time.
    const revoked = await tx.refreshToken.updateMany({
      where: {
        id: existing.id,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });

    if (revoked.count !== 1) {
      throw new AppError(401, "UNAUTHORIZED", "Refresh token has already been used");
    }

    await tx.refreshToken.create({
      data: {
        userId: existing.userId,
        tokenHash: newTokenHash,
        expiresAt: newExpiresAt,
      },
    });
  });

  const accessToken = signAccessToken(existing.userId);

  return {
    accessToken,
    refreshToken: newRawRefreshToken,
  };
}

export async function logout(
  userId: string,
  rawRefreshToken: string | undefined
): Promise<void> {
  if (!rawRefreshToken) {
    return;
  }

  // Filtering by `userId` ensures a user can only revoke their own session token
  await prisma.refreshToken.updateMany({
    where: {
      tokenHash: hashToken(rawRefreshToken),
      userId,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
}