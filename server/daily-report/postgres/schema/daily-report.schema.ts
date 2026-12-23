import { pgTable, uuid, text, timestamp, index } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
    legacyObjectIdColumn,
    legacyObjectIdIndex,
    softDeleteColumns,
    timestampColumns,
} from "../../../database/postgres/columns";

// Tenant-scoped. report_ids → claim_review (no FK per D3).
export const dailyReport = pgTable(
    "daily_report",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        ...legacyObjectIdColumn(),
        reportIds: uuid("report_ids")
            .array()
            .notNull()
            .default(sql`'{}'::uuid[]`),
        date: timestamp("date", { withTimezone: true }).notNull(),
        nameSpace: text("name_space").notNull(),
        ...softDeleteColumns(),
        ...timestampColumns(),
    },
    (t) => [
        legacyObjectIdIndex("daily_report", t.legacyObjectId),
        index("daily_report_name_space_date_idx").on(t.nameSpace, t.date),
    ]
);

export type DailyReportRow = typeof dailyReport.$inferSelect;
export type DailyReportInsert = typeof dailyReport.$inferInsert;
