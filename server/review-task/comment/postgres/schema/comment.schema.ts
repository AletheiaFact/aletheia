import {
    pgTable,
    uuid,
    text,
    boolean,
    integer,
    index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
    legacyObjectIdColumn,
    legacyObjectIdIndex,
    softDeleteColumns,
    timestampColumns,
} from "../../../../database/postgres/columns";

// user_id → app_user, target_id the commented task or parent comment,
// reply_ids → comment in display order (no FKs per D3).
export const comment = pgTable(
    "comment",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        ...legacyObjectIdColumn(),
        from: integer("from"),
        to: integer("to"),
        comment: text("comment").notNull(),
        text: text("text").notNull(),
        userId: uuid("user_id").notNull(),
        targetId: uuid("target_id").notNull(),
        resolved: boolean("resolved").notNull().default(false),
        replyIds: uuid("reply_ids")
            .array()
            .notNull()
            .default(sql`'{}'::uuid[]`),
        isReply: boolean("is_reply").notNull().default(false),
        type: text("type").notNull().default("review"),
        ...softDeleteColumns(),
        ...timestampColumns(),
    },
    (t) => [
        legacyObjectIdIndex("comment", t.legacyObjectId),
        index("comment_target_id_idx").on(t.targetId),
        index("comment_user_id_idx").on(t.userId),
        index("comment_reply_ids_idx").using("gin", t.replyIds),
    ]
);

export type CommentRow = typeof comment.$inferSelect;
export type CommentInsert = typeof comment.$inferInsert;
