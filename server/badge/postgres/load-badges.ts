import { eq, inArray } from "drizzle-orm";
import type { DrizzleClient } from "../../database/postgres/connection";
import type { IBadge } from "../../interfaces/badge.interface";
import { toImageEntity } from "../../claim/postgres/content.entity";
import { image } from "../../claim/types/image/postgres/schema/image.schema";
import { toBadgeDocument } from "./badge.entity";
import { badge } from "./schema/badge.schema";

/** The badges of many users in one query, keyed by id, image populated. */
export async function loadBadges(
    db: DrizzleClient,
    ids: string[]
): Promise<Map<string, IBadge>> {
    const unique = Array.from(new Set(ids));
    if (unique.length === 0) return new Map();
    const rows = await db
        .select({ badge, image })
        .from(badge)
        .leftJoin(image, eq(image.id, badge.imageId))
        .where(inArray(badge.id, unique));
    return new Map(
        rows.map((row) => [
            row.badge.id,
            toBadgeDocument(
                row.badge,
                // A populated document, which serializes the `id` virtual.
                row.image
                    ? { ...toImageEntity(row.image), id: row.image.id }
                    : null
            ),
        ])
    );
}
