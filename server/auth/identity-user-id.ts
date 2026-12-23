import dbConfig from "../config/db.config";
import { toEntityUuid } from "../database/postgres/entity-uuid";

/**
 * The id of our user behind an Ory `traits.user_id`. Identities created
 * before the Postgres cutover keep the Mongo ObjectId in that trait, so on
 * Postgres it is translated to the uuid of the backfilled row. Undefined
 * means the trait names no user: callers must deny, never fall back.
 */
export function resolveIdentityUserId(
    userId: unknown,
    backend: typeof dbConfig.type = dbConfig.type
): string | undefined {
    if (backend === "postgres") return toEntityUuid(userId) ?? undefined;
    return (userId as string | null) ?? undefined;
}
