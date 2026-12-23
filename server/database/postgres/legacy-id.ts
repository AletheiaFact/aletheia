import { createHash } from "node:crypto";

/**
 * Namespace of every uuid derived from a Mongo ObjectId. NEVER change it:
 * the backfill, the Ory `traits.user_id` rewrite and any code translating an
 * old id must all derive the same uuid from the same ObjectId.
 */
export const LEGACY_ID_NAMESPACE = "6f1f6c0e-5b0a-5d0e-9b3a-0a1e7e1a0001";

const OBJECT_ID_HEX = /^[0-9a-f]{24}$/i;

export function isLegacyIdHex(value: unknown): value is string {
    return typeof value === "string" && OBJECT_ID_HEX.test(value);
}

/**
 * Deterministic uuid v5 (RFC 9562: SHA-1 over namespace bytes + name) of a
 * Mongo ObjectId given as 24 hex characters. The name is lowercased first, so
 * both spellings of an ObjectId map to the same row.
 */
export function legacyIdToUuid(hex: string): string {
    if (!isLegacyIdHex(hex)) {
        throw new TypeError(
            `legacyIdToUuid expects a 24-character hex ObjectId, got ${JSON.stringify(
                hex
            )}`
        );
    }
    const bytes = createHash("sha1")
        .update(Buffer.from(LEGACY_ID_NAMESPACE.replace(/-/g, ""), "hex"))
        .update(hex.toLowerCase(), "utf8")
        .digest()
        .subarray(0, 16);
    bytes[6] = (bytes[6] & 0x0f) | 0x50;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const out = bytes.toString("hex");
    return [
        out.slice(0, 8),
        out.slice(8, 12),
        out.slice(12, 16),
        out.slice(16, 20),
        out.slice(20),
    ].join("-");
}
