import {
    pgTable,
    uuid,
    text,
    boolean,
    bigserial,
    doublePrecision,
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
} from "../../../../../database/postgres/columns";

// content_ids are the approved speeches in display order (no FKs per D3).
export const debate = pgTable(
    "debate",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        ...legacyObjectIdColumn(),
        type: text("type").notNull().default("debate"),
        dataHash: text("data_hash").notNull(),
        contentIds: uuid("content_ids")
            .array()
            .notNull()
            .default(sql`'{}'::uuid[]`),
        isLive: boolean("is_live").notNull().default(false),
        claimRevisionId: uuid("claim_revision_id").notNull(),
        ...softDeleteColumns(),
        ...timestampColumns(),
    },
    (t) => [
        legacyObjectIdIndex("debate", t.legacyObjectId),
        index("debate_claim_revision_id_idx").on(t.claimRevisionId),
        index("debate_content_ids_idx").using("gin", t.contentIds),
        index("debate_is_live_idx").on(t.isLive, t.createdAt),
    ]
);

export type DebateRow = typeof debate.$inferSelect;
export type DebateInsert = typeof debate.$inferInsert;

/**
 * Embedded `transcriptTurns` in Mongo. A table here, so approving one turn
 * never rewrites the others. `position` keeps the append order.
 */
export const debateTranscriptTurn = pgTable(
    "debate_transcript_turn",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        ...legacyObjectIdColumn(),
        debateId: uuid("debate_id").notNull(),
        position: bigserial("position", { mode: "number" }).notNull(),
        speechId: uuid("speech_id").notNull(),
        personalityId: uuid("personality_id").notNull(),
        text: text("text").notNull(),
        status: text("status").notNull().default("draft"),
        externalId: text("external_id"),
        startedAt: timestamp("started_at", { withTimezone: true }),
        checkability: doublePrecision("checkability"),
        reviewedBy: uuid("reviewed_by"),
        reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    },
    (t) => [
        legacyObjectIdIndex("debate_transcript_turn", t.legacyObjectId),
        index("debate_transcript_turn_debate_id_idx").on(
            t.debateId,
            t.position
        ),
        // Two requests at the same time cannot add the same turn twice
        uniqueIndex("debate_transcript_turn_external_id_uq")
            .on(t.debateId, t.externalId)
            .where(sql`${t.externalId} IS NOT NULL`),
        index("debate_transcript_turn_speech_id_idx").on(t.speechId),
        index("debate_transcript_turn_personality_id_idx").on(t.personalityId),
    ]
);

export type DebateTranscriptTurnRow = typeof debateTranscriptTurn.$inferSelect;
export type DebateTranscriptTurnInsert =
    typeof debateTranscriptTurn.$inferInsert;
