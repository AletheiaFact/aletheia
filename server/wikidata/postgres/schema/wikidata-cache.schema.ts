import {
    pgTable,
    uuid,
    text,
    jsonb,
    index,
    uniqueIndex,
} from "drizzle-orm/pg-core";

import {
    legacyObjectIdColumn,
    legacyObjectIdIndex,
    softDeleteColumns,
    timestampColumns,
} from "../../../database/postgres/columns";

// Cache only: rows older than WIKIDATA_CACHE_TTL_SECONDS count as absent
// (Postgres has no TTL index). Not part of the backfill.
export const wikidataCache = pgTable(
    "wikidata_cache",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        ...legacyObjectIdColumn(),
        wikidataId: text("wikidata_id").notNull(),
        language: text("language").notNull(),
        props: jsonb("props").$type<Record<string, any>>().notNull(),
        ...softDeleteColumns(),
        ...timestampColumns(),
    },
    (t) => [
        legacyObjectIdIndex("wikidata_cache", t.legacyObjectId),
        uniqueIndex("wikidata_cache_wikidata_id_language_uq").on(
            t.wikidataId,
            t.language
        ),
        index("wikidata_cache_created_at_idx").on(t.createdAt),
    ]
);

export type WikidataCacheRow = typeof wikidataCache.$inferSelect;
export type WikidataCacheInsert = typeof wikidataCache.$inferInsert;
