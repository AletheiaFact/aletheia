import { pgTable, uuid, text, jsonb, index } from "drizzle-orm/pg-core";

import {
    legacyObjectIdColumn,
    legacyObjectIdIndex,
    softDeleteColumns,
    timestampColumns,
} from "../../../database/postgres/columns";

// Queue polled by the AI worker, oldest pending first.
export const aiTask = pgTable(
    "ai_task",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        ...legacyObjectIdColumn(),
        type: text("type").notNull(),
        state: text("state").notNull().default("pending"),
        content: jsonb("content").$type<any>().notNull(),
        callbackRoute: text("callback_route").notNull(),
        callbackParams: jsonb("callback_params")
            .$type<Record<string, any>>()
            .notNull(),
        ...softDeleteColumns(),
        ...timestampColumns(),
    },
    (t) => [
        legacyObjectIdIndex("ai_task", t.legacyObjectId),
        index("ai_task_state_created_at_idx").on(t.state, t.createdAt),
    ]
);

export type AiTaskRow = typeof aiTask.$inferSelect;
export type AiTaskInsert = typeof aiTask.$inferInsert;
