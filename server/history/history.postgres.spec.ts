import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { PostgresHistoryService } from "./postgres/history.service";
import { history } from "./postgres/schema/history.schema";
import { HistoryType, TargetModel } from "./types/history.enums";
import { getTestDrizzle, resetTestDrizzle } from "../tests/postgres-setup";

describe.skipIf(process.env.DB_TYPE !== "postgres")(
    "history postgres-only",
    () => {
        let db: Awaited<ReturnType<typeof getTestDrizzle>>;
        let service: PostgresHistoryService;
        const targetId = randomUUID();

        const params = (user: any) =>
            service.getHistoryParams(
                targetId,
                TargetModel.Claim,
                user,
                HistoryType.Create,
                {}
            );
        const rowFor = async (id: unknown) =>
            (
                await db
                    .select()
                    .from(history)
                    .where(eq(history.id, String(id)))
            )[0];

        beforeEach(async () => {
            await resetTestDrizzle();
            db = await getTestDrizzle();
            service = new PostgresHistoryService(db);
        });

        it("splits the mixed user between user_id and performed_by", async () => {
            const userId = randomUUID();
            const internal = await service.createHistory(params(userId));
            expect(await rowFor(internal._id)).toMatchObject({
                userId,
                performedBy: null,
            });
            const bot = await service.createHistory(params("chatbot-1"));
            expect(await rowFor(bot._id)).toMatchObject({
                userId: null,
                performedBy: "chatbot-1",
            });
        });

        it("createHistory joins the caller's transaction", async () => {
            await expect(
                db.transaction(async (tx) => {
                    await service.createHistory(params(null), tx);
                    throw new Error("rolled back");
                })
            ).rejects.toThrow("rolled back");
            expect(await db.select().from(history)).toEqual([]);
        });

        it("keeps write order when two entries share a date", async () => {
            const date = new Date();
            for (const n of [1, 2, 3]) {
                await service.createHistory({
                    ...params(null),
                    details: { after: { n } },
                    date,
                });
            }
            const res = await service.getHistoryForTarget(
                targetId,
                TargetModel.Claim,
                {}
            );
            expect(res.history.map((h) => h.details.after?.n)).toEqual([
                1, 2, 3,
            ]);
        });
    }
);
