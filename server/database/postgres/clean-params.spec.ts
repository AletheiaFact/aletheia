import { eq, sql } from "drizzle-orm";
import { getTestDrizzle, resetTestDrizzle } from "../../tests/postgres-setup";
import { cleanJson } from "./clean-params";
import { copilotSession, topic } from "./schema";

const NUL = "\0";
const LONE = "\ud83d";

describe("cleanJson", () => {
    const clean = (value: unknown) =>
        JSON.parse(cleanJson(JSON.stringify(value)));

    it("removes NUL from nested values and keys", () => {
        expect(clean({ [`k${NUL}`]: [`a${NUL}b`, { c: NUL }], n: 1 })).toEqual({
            k: ["ab", { c: "" }],
            n: 1,
        });
    });

    it("replaces an unpaired surrogate and keeps a pair, escaped or not", () => {
        expect(clean([`x${LONE}`, `${"\ude00"}y`, "😀"])).toEqual([
            "x\ufffd",
            "\ufffdy",
            "😀",
        ]);
        expect(cleanJson(String.raw`"\ud83d\ude00"`)).toBe(
            String.raw`"\ud83d\ude00"`
        );
    });

    it("keeps text that only looks like an escape", () => {
        const value = [
            String.raw`\u0000`,
            String.raw`\\u0000`,
            String.raw`\ud83d`,
            'quote " and \n',
        ];
        expect(clean(value)).toEqual(value);
        // An escaped backslash followed by a real NUL.
        expect(clean(`\\${NUL}`)).toBe("\\");
    });
});

/** Runs on pglite, and on a real server with TEST_POSTGRES_URL. */
describe("withCleanParams", () => {
    let db: Awaited<ReturnType<typeof getTestDrizzle>>;
    const session = {
        userId: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
        claimReviewDataHash: `ha${NUL}sh`,
        messages: [{ content: `a${NUL}b${LONE}`, literal: "\\u0000" }],
    };
    const cleaned = [{ content: "ab\ufffd", literal: "\\u0000" }];

    beforeEach(async () => {
        await resetTestDrizzle();
        db = await getTestDrizzle();
    }, 60_000);

    it("cleans text, text[] and jsonb columns on insert", async () => {
        const [stored] = await db
            .insert(topic)
            .values({
                name: `na${NUL}me ${String.raw`\u0000`}`,
                slug: "s",
                language: "pt",
                aliases: [`x${NUL}`, 'q"\\y'],
            })
            .returning();
        expect(stored.name).toBe(String.raw`name \u0000`);
        expect(stored.aliases).toEqual(["x", 'q"\\y']);

        const [row] = await db
            .insert(copilotSession)
            .values(session)
            .returning();
        expect(row.claimReviewDataHash).toBe("hash");
        expect(row.messages).toEqual(cleaned);
    });

    it("cleans updates, raw jsonb casts and transactions", async () => {
        const [{ id }] = await db
            .insert(copilotSession)
            .values({ ...session, messages: [] })
            .returning();
        const [row] = await db.transaction(async (tx) => {
            await tx
                .update(copilotSession)
                .set({ context: { a: NUL } })
                .where(eq(copilotSession.id, id));
            return tx
                .update(copilotSession)
                .set({
                    messages: sql`${
                        copilotSession.messages
                    } || ${JSON.stringify(session.messages)}::jsonb`,
                })
                .where(eq(copilotSession.id, id))
                .returning();
        });
        expect(row.messages).toEqual(cleaned);
        expect(row.context).toEqual({ a: "" });
    });

    it("cleans read filters, so a row is found by the value it was written with", async () => {
        await db.insert(copilotSession).values(session);
        const rows = await db
            .select()
            .from(copilotSession)
            .where(
                eq(
                    copilotSession.claimReviewDataHash,
                    session.claimReviewDataHash
                )
            );
        expect(rows).toHaveLength(1);
        expect(
            await db.query.copilotSession.findFirst({
                where: eq(
                    copilotSession.claimReviewDataHash,
                    session.claimReviewDataHash
                ),
            })
        ).toBeDefined();
    });
});
