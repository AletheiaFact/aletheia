import {
    pgTable,
    uuid,
    text,
    timestamp,
    jsonb,
    index,
} from "drizzle-orm/pg-core";

import {
    legacyObjectIdColumn,
    legacyObjectIdIndex,
    softDeleteColumns,
    timestampColumns,
} from "../../../database/postgres/columns";

// Audit trail. (target_model, target_id) is polymorphic. The Mongo `user` is a
// mixed value: an internal user lands in user_id, anything else (a list of
// users, an M2M client, a chatbot id) in performed_by.
export const history = pgTable(
    "history",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        ...legacyObjectIdColumn(),
        targetId: uuid("target_id").notNull(),
        targetModel: text("target_model").notNull(),
        userId: uuid("user_id"),
        performedBy: jsonb("performed_by").$type<unknown>(),
        type: text("type").notNull(),
        details: jsonb("details")
            .$type<{ after?: any; before?: any }>()
            .notNull(),
        date: timestamp("date", { withTimezone: true }).notNull(),
        ...softDeleteColumns(),
        ...timestampColumns(),
    },
    (t) => [
        legacyObjectIdIndex("history", t.legacyObjectId),
        index("history_target_idx").on(t.targetModel, t.targetId, t.date),
        index("history_user_id_idx").on(t.userId),
    ]
);

export type HistoryRow = typeof history.$inferSelect;
export type HistoryInsert = typeof history.$inferInsert;
