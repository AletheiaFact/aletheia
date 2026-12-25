import { pgTable, uuid, text, index, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
    legacyObjectIdColumn,
    legacyObjectIdIndex,
    softDeleteColumns,
    timestampColumns,
} from "../../../database/postgres/columns";

// Global. logo_id → image (no FK per D3).
export const organization = pgTable(
    "organization",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        ...legacyObjectIdColumn(),
        name: text("name").notNull(),
        slug: text("slug").notNull(),
        logoId: uuid("logo_id").notNull(),
        website: text("website"),
        ...softDeleteColumns(),
        ...timestampColumns(),
    },
    (t) => [
        legacyObjectIdIndex("organization", t.legacyObjectId),
        uniqueIndex("organization_slug_uq")
            .on(t.slug)
            .where(sql`${t.isDeleted} = false`),
        index("organization_logo_id_idx").on(t.logoId),
        index("organization_name_trgm_idx").using(
            "gin",
            sql`${t.name} gin_trgm_ops`
        ),
    ]
);

export type OrganizationRow = typeof organization.$inferSelect;
export type OrganizationInsert = typeof organization.$inferInsert;
