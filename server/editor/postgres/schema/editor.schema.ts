import { pgTable, uuid, jsonb, index } from "drizzle-orm/pg-core";

import {
    legacyObjectIdColumn,
    legacyObjectIdIndex,
    softDeleteColumns,
    timestampColumns,
} from "../../../database/postgres/columns";

// Debate editor content. reference_id is the edited debate.
export const editor = pgTable(
    "editor",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        ...legacyObjectIdColumn(),
        editorContentObject: jsonb("editor_content_object")
            .$type<Record<string, any>>()
            .notNull()
            .default({}),
        referenceId: uuid("reference_id").notNull(),
        ...softDeleteColumns(),
        ...timestampColumns(),
    },
    (t) => [
        legacyObjectIdIndex("editor", t.legacyObjectId),
        index("editor_reference_id_idx").on(t.referenceId),
    ]
);

export type EditorRow = typeof editor.$inferSelect;
export type EditorInsert = typeof editor.$inferInsert;
