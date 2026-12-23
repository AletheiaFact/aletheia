import { Inject, Injectable } from "@nestjs/common";
import { asc, eq, sql } from "drizzle-orm";
import type {
    BadgeCreateInput,
    BadgeUpdateInput,
    IBadgeService,
} from "../../interfaces/badge.service.interface";
import { IBadge } from "../../interfaces/badge.interface";
import { DRIZZLE } from "../../database/postgres/postgres.provider";
import type { DrizzleClient } from "../../database/postgres/connection";
import { toImageEntity } from "../../claim/postgres/content.entity";
import { image } from "../../claim/types/image/postgres/schema/image.schema";
import { appUser } from "../../users/postgres/schema/user.schema";
import { withVirtualId } from "../../database/postgres/entity-id";
import { toBadgeDocument } from "./badge.entity";
import { badge } from "./schema/badge.schema";

@Injectable()
export class PostgresBadgeService implements IBadgeService {
    constructor(@Inject(DRIZZLE) private readonly db: DrizzleClient) {}

    async create(input: BadgeCreateInput): Promise<IBadge> {
        const [row] = await this.db
            .insert(badge)
            .values({
                name: input.name,
                description: input.description,
                imageId: String(input.image._id),
            })
            .returning();
        return toBadgeDocument(row);
    }

    async update(input: BadgeUpdateInput): Promise<IBadge | null> {
        const [row] = await this.db
            .update(badge)
            .set({
                name: input.name,
                description: input.description,
                imageId: String(input.image._id),
                updatedAt: new Date(),
            })
            .where(eq(badge.id, String(input._id)))
            .returning();
        return row ? toBadgeDocument(row) : null;
    }

    /** Every badge with its image and the ids of the users who hold it. */
    async listAll(): Promise<IBadge[]> {
        const rows = await this.db
            .select({
                badge,
                image,
                users: sql<{ _id: string }[]>`(
                    SELECT coalesce(
                        jsonb_agg(
                            jsonb_build_object('_id', holder.id)
                            ORDER BY holder.created_at, holder.id
                        ),
                        '[]'::jsonb
                    )
                    FROM ${appUser} AS holder
                    WHERE holder.badge_ids @> ARRAY[${badge.id}]
                )`,
            })
            .from(badge)
            .leftJoin(image, eq(image.id, badge.imageId))
            .orderBy(asc(badge.createdAt), asc(badge.id));
        return rows.map((row) => ({
            ...toBadgeDocument(
                row.badge,
                // A $lookup document on Mongo, so without the `id` virtual.
                row.image
                    ? withVirtualId({
                          ...toImageEntity(row.image),
                          _id: row.image.id,
                      })
                    : null
            ),
            users: row.users,
        }));
    }

    async getById(badgeId: string): Promise<IBadge | null> {
        const [row] = await this.db
            .select()
            .from(badge)
            .where(eq(badge.id, badgeId))
            .limit(1);
        return row ? toBadgeDocument(row) : null;
    }
}
