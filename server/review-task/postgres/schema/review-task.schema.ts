import {
    pgTable,
    uuid,
    text,
    jsonb,
    index,
    uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
    legacyObjectIdColumn,
    legacyObjectIdIndex,
    softDeleteColumns,
    timestampColumns,
} from "../../../database/postgres/columns";

// Tenant-scoped. machine is the persisted XState snapshot, ids inside it
// included. (review_task_type, target_id) is the claim, source or
// verification request under review (no FK per D3).
export const reviewTask = pgTable(
    "review_task",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        ...legacyObjectIdColumn(),
        machine: jsonb("machine").$type<Record<string, any>>().notNull(),
        dataHash: text("data_hash").notNull(),
        reportModel: text("report_model").notNull(),
        classificationMethodology: text("classification_methodology"),
        nameSpace: text("name_space").notNull().default("main"),
        targetId: uuid("target_id").notNull(),
        reviewTaskType: text("review_task_type").notNull(),
        ...softDeleteColumns(),
        ...timestampColumns(),
    },
    (t) => [
        legacyObjectIdIndex("review_task", t.legacyObjectId),
        uniqueIndex("review_task_data_hash_uq").on(t.dataHash),
        index("review_task_listing_idx").on(
            t.nameSpace,
            t.reviewTaskType,
            t.createdAt
        ),
        index("review_task_target_id_idx").on(t.targetId),
        index("review_task_machine_value_idx").using(
            "gin",
            sql`(${t.machine} -> 'value') jsonb_path_ops`
        ),
        index("review_task_review_data_idx").using(
            "gin",
            sql`(${t.machine} #> '{context,reviewData}') jsonb_path_ops`
        ),
    ]
);

export type ReviewTaskRow = typeof reviewTask.$inferSelect;
export type ReviewTaskInsert = typeof reviewTask.$inferInsert;
