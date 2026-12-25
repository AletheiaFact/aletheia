import {
    pgTable,
    uuid,
    text,
    jsonb,
    index,
    uniqueIndex,
} from "drizzle-orm/pg-core";
import { getTableColumns, sql } from "drizzle-orm";
import type {
    StageDurations,
    StoredStateHistoryEntry,
} from "../../../../lib/review-task-metrics";
import {
    legacyObjectIdColumn,
    legacyObjectIdIndex,
    softDeleteColumns,
    timestampColumns,
} from "../../../database/postgres/columns";

/** An entry of `state_history`: jsonb holds the date as ISO text. */
export type StateHistoryRowEntry = Omit<StoredStateHistoryEntry, "at"> & {
    at: string;
};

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
        // Derived from the task's history rows, and written only by
        // ReviewTaskStageHistoryService. Null until a row gives a
        // state. Not in `reviewTaskColumns`: read them by name.
        stateHistory: jsonb("state_history").$type<StateHistoryRowEntry[]>(),
        stageDurations: jsonb("stage_durations").$type<StageDurations>(),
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

const {
    stateHistory: _stateHistory,
    stageDurations: _stageDurations,
    ...defaultColumns
} = getTableColumns(reviewTask);

/**
 * What every read of a task selects, and every write returns: all but the
 * derived stage history, as `select: false` does on Mongo.
 */
export const reviewTaskColumns = defaultColumns;

type DerivedColumn = "stateHistory" | "stageDurations";
/** `never`, so that a bare `select()` does not type-check as a row. */
export type ReviewTaskRow = Omit<
    typeof reviewTask.$inferSelect,
    DerivedColumn
> &
    { [column in DerivedColumn]?: never };
export type ReviewTaskInsert = typeof reviewTask.$inferInsert;
