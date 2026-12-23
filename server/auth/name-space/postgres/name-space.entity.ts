import type { NameSpaceRow } from "./schema/name-space.schema";

/** `users` holds ids unless the user entities are given. */
export function toNameSpaceEntity(
    row: NameSpaceRow,
    users: unknown[] = row.userIds
) {
    const { userIds, legacyObjectId, isDeleted, deletedAt, ...rest } = row;
    return { ...rest, _id: row.id, users };
}
