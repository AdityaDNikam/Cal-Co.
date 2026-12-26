import crypto from "node:crypto";
import { env } from "../constants.js";
import { AppError } from "./AppError.js";

/**
 * Generates HMAC-SHA256 authentication headers matching `ai-service/app/core/security.py`.
 * Payload format: `${timestamp}.${METHOD}.${pathname}`
 */
export function signInternalRequest(
    method: string,
    path: string,
    timestamp: number = Math.floor(Date.now() / 1000)
): { "X-Timestamp": string; "X-Internal-Signature": string } {
    const payload = `${timestamp}.${method.toUpperCase()}.${path}`;
    const signature = crypto
        .createHmac("sha256", env.INTERNAL_SECRET)
        .update(payload, "utf8")
        .digest("hex");

    return {
        "X-Timestamp": String(timestamp),
        "X-Internal-Signature": signature,
    };
}

/**
 * Sends an authenticated HTTP request from Express to the FastAPI AI service.
 */
export async function callAiService<T>(
    path: string,
    init: RequestInit = {}
): Promise<T> {
    const url = new URL(path, env.AI_SERVICE_URL);
    const method = (init.method ?? "GET").toUpperCase();
    const authHeaders = signInternalRequest(method, url.pathname);

    let response: Response;
    try {
        response = await fetch(url, {
            ...init,
            method,
            headers: {
                ...(init.body ? { "Content-Type": "application/json" } : {}),
                ...init.headers,
                ...authHeaders,
            },
        });
    } catch (error) {
        throw new AppError(502, "AI_SERVICE_UNREACHABLE", "Could not reach AI service", {
            reason: error instanceof Error ? error.message : String(error),
        });
    }

    if (!response.ok) {
        const errorBody = await response.text().catch(() => "");
        throw new AppError(
            502,
            "AI_SERVICE_ERROR",
            `AI service responded with status ${response.status}`,
            { status: response.status, body: errorBody }
        );
    }

    return (await response.json()) as T;
}
