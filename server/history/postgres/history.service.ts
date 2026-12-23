import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { IHistoryService } from "../../interfaces/history.service.interface";
import type { EntityRef } from "../../interfaces/entity-ref.type";
import { DRIZZLE } from "../../database/postgres/postgres.provider";
import type { DrizzleClient } from "../../database/postgres/connection";
import { appUser } from "../../users/postgres/schema/user.schema";
import type { HistoryType, TargetModel } from "../types/history.enums";
import type {
    AfterAndBeforeType,
    HistoryEntry,
    HistoryItem,
    HistoryQuery,
    HistoryResponse,
    IHideableContent,
    PerformedBy,
} from "../types/history.interfaces";
import {
    canHaveHideDescription,
    hideDescription,
    historyPagination,
    LATEST_HIDE_QUERY,
} from "../shared/history.rules";
import { history } from "./schema/history.schema";
import type { HistoryRow } from "./schema/history.schema";

const isUuid = (value: unknown): value is string =>
    z.guid().safeParse(value).success;

/** The user columns become Mongo's single `user` value again. */
function toHistoryEntity(
    row: HistoryRow,
    user: { id: string; name: string } | null = null
): HistoryItem {
    return {
        _id: row.id,
        targetId: row.targetId,
        targetModel: row.targetModel as TargetModel,
        user: user
            ? { _id: user.id, name: user.name }
            : row.userId ?? (row.performedBy as PerformedBy) ?? null,
        type: row.type as HistoryType,
        details: row.details as HistoryItem["details"],
        date: row.date,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    };
}

@Injectable()
export class PostgresHistoryService implements IHistoryService {
    constructor(@Inject(DRIZZLE) private readonly db: DrizzleClient) {}

    getHistoryParams(
        dataId: string,
        targetModel: TargetModel,
        performedBy: PerformedBy,
        type: HistoryType,
        latestChange: AfterAndBeforeType | null,
        previousChange?: AfterAndBeforeType | null
    ): HistoryEntry {
        if (!isUuid(dataId)) {
            throw new BadRequestException(`Invalid dataId received: ${dataId}`);
        }
        return {
            targetId: dataId,
            targetModel,
            user: performedBy,
            type,
            details: { after: latestChange, before: previousChange },
            date: new Date(),
        };
    }

    async createHistory(
        data: HistoryEntry,
        session?: unknown
    ): Promise<HistoryItem> {
        const executor = (session as DrizzleClient | undefined) ?? this.db;
        const { user } = data;
        const [row] = await executor
            .insert(history)
            .values({
                targetId: String(data.targetId),
                targetModel: data.targetModel,
                userId: isUuid(user) ? user : null,
                performedBy: isUuid(user) ? null : user ?? null,
                type: data.type,
                details: data.details,
                date: data.date,
            })
            .returning();
        return toHistoryEntity(row);
    }

    async getHistoryForTarget(
        targetId: string,
        targetModel: TargetModel,
        query: HistoryQuery
    ): Promise<HistoryResponse> {
        const { page, pageSize, descending } = historyPagination(query);
        const direction = descending ? desc : asc;
        const where = and(
            eq(history.targetModel, targetModel),
            eq(history.targetId, targetId),
            query.type?.length ? inArray(history.type, query.type) : undefined
        );

        const [rows, [{ total }]] = await Promise.all([
            this.db
                .select({
                    entry: history,
                    user: { id: appUser.id, name: appUser.name },
                })
                .from(history)
                .leftJoin(appUser, eq(appUser.id, history.userId))
                .where(where)
                // created_at and id only break ties between equal dates.
                .orderBy(
                    direction(history.date),
                    direction(history.createdAt),
                    direction(history.id)
                )
                .offset(page * pageSize)
                .limit(pageSize),
            this.db
                .select({ total: sql<number>`count(*)::int` })
                .from(history)
                .where(where),
        ]);

        return {
            history: rows.map(({ entry, user }) =>
                toHistoryEntity(entry, user)
            ),
            totalChanges: total,
            totalPages: Math.ceil(total / pageSize),
            page,
            pageSize,
        };
    }

    /**
     * Severs the identity link of every entry the user performed, alone or in
     * a list of users. The rows stay (LGPD/GDPR erasure keeps the audit).
     */
    async scrubUserReferences(
        userId: EntityRef
    ): Promise<{ modifiedCount: number }> {
        const id = String(userId);
        const rows = await this.db
            .update(history)
            .set({ userId: null, performedBy: null, updatedAt: new Date() })
            .where(
                or(
                    isUuid(id) ? eq(history.userId, id) : undefined,
                    sql`${history.performedBy} @> ${JSON.stringify(id)}::jsonb`
                )
            )
            .returning({ id: history.id });
        return { modifiedCount: rows.length };
    }

    async getDescriptionForHide(
        content: IHideableContent,
        target: TargetModel
    ): Promise<string> {
        if (!canHaveHideDescription(content)) return "";
        const { history: entries } = await this.getHistoryForTarget(
            content._id,
            target,
            LATEST_HIDE_QUERY
        );
        return hideDescription(entries);
    }
}
