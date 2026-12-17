import argon2 from "argon2";

// `: Promise<string>` guarantees this async helper resolves to a hashed string
export async function hashPassword(plainPassword: string): Promise<string> {
    // `argon2.hash` automatically generates a cryptographic salt and embeds it in the output
    return argon2.hash(plainPassword);
}

// `: Promise<boolean>` guarantees this resolves to `true` (match) or `false` (mismatch)
export async function verifyPassword(
    hash: string,
    plainPassword: string
): Promise<boolean> {
    return argon2.verify(hash, plainPassword);
}