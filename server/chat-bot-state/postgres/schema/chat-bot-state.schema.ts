import { pgTable, uuid, text, jsonb, uniqueIndex } from "drizzle-orm/pg-core";

import {
    legacyObjectIdColumn,
    legacyObjectIdIndex,
    softDeleteColumns,
    timestampColumns,
} from "../../../database/postgres/columns";

// One XState snapshot per conversation.
export const chatBotState = pgTable(
    "chat_bot_state",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        ...legacyObjectIdColumn(),
        dataHash: text("data_hash").notNull(),
        machine: jsonb("machine").$type<Record<string, any>>().notNull(),
        ...softDeleteColumns(),
        ...timestampColumns(),
    },
    (t) => [
        legacyObjectIdIndex("chat_bot_state", t.legacyObjectId),
        uniqueIndex("chat_bot_state_data_hash_uq").on(t.dataHash),
    ]
);

export type ChatBotStateRow = typeof chatBotState.$inferSelect;
export type ChatBotStateInsert = typeof chatBotState.$inferInsert;
