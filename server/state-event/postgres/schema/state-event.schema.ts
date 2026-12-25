import {
    pgTable,
    uuid,
    text,
    boolean,
    timestamp,
    index,
} from "drizzle-orm/pg-core";

import {
    legacyObjectIdColumn,
    legacyObjectIdIndex,
    softDeleteColumns,
    timestampColumns,
} from "../../../database/postgres/columns";

// Append-only. claim_id → claim, task_id → review_task (no FKs per D3).
export const stateEvent = pgTable(
    "state_event",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        ...legacyObjectIdColumn(),
        claimId: uuid("claim_id").notNull(),
        type: text("type").notNull(),
        taskId: uuid("task_id"),
        draft: boolean("draft").notNull(),
        date: timestamp("date", { withTimezone: true }).notNull(),
        ...softDeleteColumns(),
        ...timestampColumns(),
    },
    (t) => [
        legacyObjectIdIndex("state_event", t.legacyObjectId),
        index("state_event_claim_id_idx").on(t.claimId),
        index("state_event_task_id_idx").on(t.taskId),
    ]
);

export type StateEventRow = typeof stateEvent.$inferSelect;
export type StateEventInsert = typeof stateEvent.$inferInsert;
