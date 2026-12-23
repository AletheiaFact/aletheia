import { Inject, Injectable } from "@nestjs/common";
import { and, arrayContains, asc, eq, inArray } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { loadBadges } from "../../../badge/postgres/load-badges";
import { NotImplementedError } from "../../../database/errors";
import type { DrizzleClient } from "../../../database/postgres/connection";
import { toEntityUuid } from "../../../database/postgres/entity-uuid";
import { orderedBy } from "../../../database/postgres/ordered-by";
import { DRIZZLE } from "../../../database/postgres/postgres.provider";
import type { INameSpaceService } from "../../../interfaces/name-space.service.interface";
import { NotificationService } from "../../../notifications/notifications.service";
import { appUser } from "../../../users/postgres/schema/user.schema";
import { toUserEntity } from "../../../users/postgres/user.entity";
import type { UpdateNameSpaceDTO } from "../dto/update-name-space.dto";
import {
    assertNameSpaceId,
    createNameSpaceTopic,
    ensureTopicAndSubscribers,
} from "../shared/name-space.rules";
import { toNameSpaceEntity } from "./name-space.entity";
import { nameSpace } from "./schema/name-space.schema";

const isValidId = (id: string) => toEntityUuid(id) !== null;

@Injectable()
export class PostgresNameSpaceService implements INameSpaceService {
    constructor(
        @Inject(DRIZZLE) private readonly db: DrizzleClient,
        private readonly notificationService: NotificationService
    ) {}

    /** Every namespace with its users and their badges populated. */
    async listAll(): Promise<any[]> {
        const rows = await this.select();
        const userIds = Array.from(new Set(rows.flatMap((r) => r.userIds)));
        const users = userIds.length
            ? await this.db
                  .select()
                  .from(appUser)
                  .where(inArray(appUser.id, userIds))
            : [];
        const badges = await loadBadges(
            this.db,
            users.flatMap((user) => user.badgeIds)
        );
        const entities = users.map((user) => toUserEntity(user, badges));
        return rows.map((row) =>
            toNameSpaceEntity(row, orderedBy(entities, row.userIds))
        );
    }

    async findByUser(userId: string): Promise<any[]> {
        assertNameSpaceId(userId, "User ID", isValidId);
        const rows = await this.select(
            arrayContains(nameSpace.userIds, [toEntityUuid(userId)!])
        );
        return rows.map((row) => toNameSpaceEntity(row));
    }

    async create(input: any): Promise<any> {
        const [row] = await this.db
            .insert(nameSpace)
            .values({
                name: input.name,
                slug: input.slug,
                userIds: this.toUserIds(input.users ?? []),
            })
            .returning();
        const created = toNameSpaceEntity(row);
        await createNameSpaceTopic(this.notificationService, created);
        return created;
    }

    /** Updates the row and its Novu topic; same contract as on Mongo. */
    async update(id: string, changes: UpdateNameSpaceDTO): Promise<any> {
        const rowId = toEntityUuid(changes._id);
        if (!rowId) throw new Error(`Invalid namespace id: ${changes._id}`);
        const topicKey = toEntityUuid(id) ?? id;
        const userIds = changes.users && this.toUserIds(changes.users);

        await ensureTopicAndSubscribers(this.notificationService, topicKey, {
            _id: rowId,
            name: changes.name,
            users: userIds,
        });

        const [row] = await this.db
            .update(nameSpace)
            .set({
                name: changes.name,
                slug: changes.slug,
                userIds,
                updatedAt: new Date(),
            })
            .where(eq(nameSpace.id, rowId))
            .returning();
        return row ? toNameSpaceEntity(row) : null;
    }

    /** Matches on `slug` and/or `_id`; a missing value matches nothing. */
    async findOne(match: Record<string, any>): Promise<any> {
        const conditions: SQL[] = [];
        for (const [key, value] of Object.entries(match)) {
            if (key === "slug") {
                if (typeof value !== "string") return null;
                conditions.push(eq(nameSpace.slug, value));
            } else if (key === "_id") {
                const id = toEntityUuid(value);
                if (!id) return null;
                conditions.push(eq(nameSpace.id, id));
            } else {
                throw new NotImplementedError(
                    "postgres",
                    `NameSpaceService.findOne(${key})`
                );
            }
        }
        if (conditions.length === 0) {
            throw new NotImplementedError(
                "postgres",
                "NameSpaceService.findOne(no condition)"
            );
        }
        const [row] = await this.select(and(...conditions), 1);
        return row ? toNameSpaceEntity(row) : null;
    }

    async getById(id: string): Promise<any> {
        assertNameSpaceId(id, "ID", isValidId);
        const [row] = await this.select(eq(nameSpace.id, toEntityUuid(id)!), 1);
        return row ? toNameSpaceEntity(row) : null;
    }

    private select(where?: SQL, limit?: number) {
        const query = this.db
            .select()
            .from(nameSpace)
            .where(where)
            .orderBy(asc(nameSpace.createdAt), asc(nameSpace.id));
        return limit ? query.limit(limit) : query;
    }

    /** Accepts ids and user objects, like the Mongoose cast. */
    private toUserIds(users: any[]): string[] {
        return users.map((user) => {
            const id = toEntityUuid(user?._id ?? user);
            if (!id) throw new Error("Invalid user id");
            return id;
        });
    }
}
