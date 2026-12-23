import {
    pgTable,
    uuid,
    text,
    boolean,
    timestamp,
    index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
    legacyObjectIdColumn,
    legacyObjectIdIndex,
    softDeleteColumns,
    timestampColumns,
} from "../../../database/postgres/columns";

// Tenant-scoped. (target_model, target_id) is the reviewed claim or source;
// users_ids → app_user, report_id → report (no FKs per D3).
export const claimReview = pgTable(
    "claim_review",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        ...legacyObjectIdColumn(),
        personalityId: uuid("personality_id"),
        targetId: uuid("target_id"),
        targetModel: text("target_model").notNull(),
        usersIds: uuid("users_ids")
            .array()
            .notNull()
            .default(sql`'{}'::uuid[]`),
        dataHash: text("data_hash").notNull(),
        reportId: uuid("report_id").notNull(),
        reportModel: text("report_model").notNull(),
        date: timestamp("date", { withTimezone: true }).notNull(),
        isPublished: boolean("is_published").notNull(),
        isHidden: boolean("is_hidden").notNull().default(false),
        isPartialReview: boolean("is_partial_review").notNull().default(false),
        nameSpace: text("name_space").notNull().default("main"),
        ...softDeleteColumns(),
        ...timestampColumns(),
    },
    (t) => [
        legacyObjectIdIndex("claim_review", t.legacyObjectId),
        index("claim_review_data_hash_idx").on(t.dataHash),
        index("claim_review_listing_idx").on(
            t.nameSpace,
            t.isDeleted,
            t.isHidden,
            t.isPublished,
            t.date
        ),
        index("claim_review_target_id_idx").on(t.targetId),
        index("claim_review_personality_id_idx").on(t.personalityId),
        index("claim_review_report_id_idx").on(t.reportId),
        index("claim_review_users_ids_idx").using("gin", t.usersIds),
    ]
);

export type ClaimReviewRow = typeof claimReview.$inferSelect;
export type ClaimReviewInsert = typeof claimReview.$inferInsert;
