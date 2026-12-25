import { pgTable, uuid, text, index } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
    legacyObjectIdColumn,
    legacyObjectIdIndex,
    softDeleteColumns,
    timestampColumns,
} from "../../../../database/postgres/columns";

// The tenants themselves. user_ids → app_user (no FK per D3).
export const nameSpace = pgTable(
    "name_space",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        ...legacyObjectIdColumn(),
        name: text("name").notNull(),
        slug: text("slug").notNull(),
        userIds: uuid("user_ids")
            .array()
            .notNull()
            .default(sql`'{}'::uuid[]`),
        ...softDeleteColumns(),
        ...timestampColumns(),
    },
    (t) => [
        legacyObjectIdIndex("name_space", t.legacyObjectId),
        index("name_space_slug_idx").on(t.slug),
        index("name_space_user_ids_idx").using("gin", t.userIds),
    ]
);

export type NameSpaceRow = typeof nameSpace.$inferSelect;
export type NameSpaceInsert = typeof nameSpace.$inferInsert;
