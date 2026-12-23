import {
    pgTable,
    uuid,
    text,
    boolean,
    jsonb,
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

// Global. `user` is a reserved word, hence the table name. ory_id links the
// row to its Kratos identity; badge_ids → badge (no FKs per D3).
export const appUser = pgTable(
    "app_user",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        ...legacyObjectIdColumn(),
        name: text("name").notNull(),
        email: text("email").notNull(),
        oryId: text("ory_id").notNull(),
        firstPasswordChanged: boolean("first_password_changed")
            .notNull()
            .default(false),
        role: jsonb("role")
            .$type<Record<string, string>>()
            .notNull()
            .default({ main: "regular" }),
        totp: boolean("totp").notNull().default(false),
        badgeIds: uuid("badge_ids")
            .array()
            .notNull()
            .default(sql`'{}'::uuid[]`),
        state: text("state").notNull().default("active"),
        ...softDeleteColumns(),
        ...timestampColumns(),
    },
    (t) => [
        legacyObjectIdIndex("app_user", t.legacyObjectId),
        uniqueIndex("app_user_email_uq")
            .on(t.email)
            .where(sql`${t.isDeleted} = false`),
        uniqueIndex("app_user_ory_id_uq")
            .on(t.oryId)
            .where(sql`${t.isDeleted} = false`),
        index("app_user_badge_ids_idx").using("gin", t.badgeIds),
        index("app_user_name_trgm_idx").using(
            "gin",
            sql`${t.name} gin_trgm_ops`
        ),
    ]
);

export type AppUserRow = typeof appUser.$inferSelect;
export type AppUserInsert = typeof appUser.$inferInsert;
