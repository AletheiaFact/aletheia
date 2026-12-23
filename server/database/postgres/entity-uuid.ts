import { isLegacyIdHex, legacyIdToUuid } from "./legacy-id";

const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
    if (UUID_RE.test(id)) return id.toLowerCase();
    return isLegacyIdHex(id) ? legacyIdToUuid(id) : null;
}
