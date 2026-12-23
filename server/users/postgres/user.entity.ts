import { withVirtualId } from "../../database/postgres/entity-id";
import type { IBadge } from "../../interfaces/badge.interface";
import type { AppUserRow } from "./schema/user.schema";

/**
 * The only place a user row becomes an API entity. `badges` holds ids unless
 * the badges are given. `legacyObjectId` is readable because the Ory trait of a
 * backfilled user keeps it (see OryService.buildTraits), but like `id` it is
 * never serialized.
 */
export function toUserEntity(row: AppUserRow, badges?: Map<string, IBadge>) {
    const { badgeIds, isDeleted, deletedAt, legacyObjectId, ...rest } = row;
    const entity = withVirtualId({
        ...rest,
        _id: row.id,
        badges: badges ? pickBadges(badgeIds, badges) : badgeIds,
    });
    return Object.defineProperty(entity, "legacyObjectId", {
        value: legacyObjectId,
        enumerable: false,
    }) as typeof entity & { readonly legacyObjectId: string | null };
}

/** In the user's own order; ids of deleted badges are dropped. */
export const pickBadges = (ids: string[], badges: Map<string, IBadge>) =>
    ids.map((id) => badges.get(id)).filter((b): b is IBadge => !!b);
