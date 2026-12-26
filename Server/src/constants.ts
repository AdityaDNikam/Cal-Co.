import dotenv from "dotenv";

dotenv.config();

function requireEnv(name: string): string {
    const value = process.env[name];
    if (!value) {
        throw new Error(`Missing required environment variable: ${name}`);
    }
    return value;
}

export const env = {
    PORT: Number(process.env.PORT) || 8000,
    NODE_ENV: process.env.NODE_ENV || "development",
    DATABASE_URL: requireEnv("DATABASE_URL"),
    JWT_ACCESS_SECRET: requireEnv("JWT_ACCESS_SECRET"),
    JWT_REFRESH_SECRET: requireEnv("JWT_REFRESH_SECRET"),
    CLIENT_ORIGIN: process.env.CLIENT_ORIGIN || "http://localhost:5173",
    AI_SERVICE_URL: process.env.AI_SERVICE_URL || "http://127.0.0.1:8001",
    INTERNAL_SECRET: requireEnv("INTERNAL_SECRET"),
} as const;

export const API_PREFIX = "/api/v1";
export const ACCESS_TOKEN_EXPIRY = "15m";
export const REFRESH_TOKEN_DAYS = 7;