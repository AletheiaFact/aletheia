import { withVirtualId } from "../../database/postgres/entity-id";
import type { IBadge } from "../../interfaces/badge.interface";
import type { BadgeRow } from "./schema/badge.schema";

/** The badge as Mongo serializes it; `image` is the id unless one is given. */
export function toBadgeDocument(
    row: BadgeRow,
    image: unknown = row.imageId
): IBadge {
    return withVirtualId({
        _id: row.id,
        name: row.name,
        description: row.description,
        image,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    });
}
