import { isUuid } from "./invalid-uuid";
import { isLegacyIdHex, legacyIdToUuid } from "./legacy-id";

/**
 * The uuid a reference points at: a uuid is kept (lower-cased, as Postgres
 * returns it), a Mongo ObjectId (hex string or instance) becomes the uuid its
 * row was backfilled with. Anything else is null and matches no row.
 */
export function toEntityUuid(ref: unknown): string | null {
    const id =
        typeof (ref as any)?.toHexString === "function"
            ? (ref as any).toHexString()
            : ref;
    if (typeof id !== "string") return null;
    if (isUuid(id)) return id.toLowerCase();
    return isLegacyIdHex(id) ? legacyIdToUuid(id) : null;
}
