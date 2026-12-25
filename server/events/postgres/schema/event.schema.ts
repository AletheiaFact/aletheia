import {
    pgTable,
    uuid,
    text,
    integer,
    timestamp,
    index,
    uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
    legacyObjectIdColumn,
    legacyObjectIdIndex,
    softDeleteColumns,
    timestampColumns,
} from "../../../database/postgres/columns";

// Global. main_topic_id / filter_topic_ids → topic (no FKs per D3).
export const event = pgTable(
    "event",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        ...legacyObjectIdColumn(),
        dataHash: text("data_hash").notNull(),
        badge: text("badge").notNull(),
        name: text("name").notNull(),
        slug: text("slug").notNull(),
        description: text("description").notNull(),
        location: text("location").notNull(),
        startDate: timestamp("start_date", { withTimezone: true })
            .notNull()
            .defaultNow(),
        endDate: timestamp("end_date", { withTimezone: true })
            .notNull()
            .defaultNow(),
        mainTopicId: uuid("main_topic_id").notNull(),
        filterTopicIds: uuid("filter_topic_ids")
            .array()
            .notNull()
            .default(sql`'{}'::uuid[]`),
        ...softDeleteColumns(),
        ...timestampColumns(),
    },
    (t) => [
        legacyObjectIdIndex("event", t.legacyObjectId),
        uniqueIndex("event_data_hash_uq").on(t.dataHash),
        uniqueIndex("event_slug_uq").on(t.slug),
        index("event_end_date_idx").on(t.endDate),
        index("event_main_topic_id_idx").on(t.mainTopicId),
        index("event_filter_topic_ids_idx").using("gin", t.filterTopicIds),
    ]
);

export type EventRow = typeof event.$inferSelect;
export type EventInsert = typeof event.$inferInsert;

/** Embedded `participants` in Mongo; one row per organization here. */
export const eventParticipant = pgTable(
    "event_participant",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        eventId: uuid("event_id").notNull(),
        organizationId: uuid("organization_id").notNull(),
        order: integer("order").notNull(),
    },
    (t) => [
        index("event_participant_event_id_idx").on(t.eventId, t.order),
        index("event_participant_organization_id_idx").on(t.organizationId),
    ]
);

export type EventParticipantRow = typeof eventParticipant.$inferSelect;
export type EventParticipantInsert = typeof eventParticipant.$inferInsert;
