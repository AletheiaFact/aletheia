import {
    pgTable,
    uuid,
    text,
    boolean,
    jsonb,
    index,
} from "drizzle-orm/pg-core";

import {
    legacyObjectIdColumn,
    legacyObjectIdIndex,
    softDeleteColumns,
    timestampColumns,
} from "../../../database/postgres/columns";

// user_id → app_user (no FK per D3). messages keeps insertion order.
export const copilotSession = pgTable(
    "copilot_session",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        ...legacyObjectIdColumn(),
        userId: uuid("user_id").notNull(),
        claimReviewDataHash: text("claim_review_data_hash").notNull(),
        messages: jsonb("messages")
            .$type<Array<Record<string, any>>>()
            .notNull()
            .default([]),
        context: jsonb("context").$type<Record<string, any>>(),
        isActive: boolean("is_active").notNull().default(true),
        ...softDeleteColumns(),
        ...timestampColumns(),
    },
    (t) => [
        legacyObjectIdIndex("copilot_session", t.legacyObjectId),
        index("copilot_session_user_hash_idx").on(
            t.userId,
            t.claimReviewDataHash,
            t.createdAt
        ),
    ]
);

export type CopilotSessionRow = typeof copilotSession.$inferSelect;
export type CopilotSessionInsert = typeof copilotSession.$inferInsert;
