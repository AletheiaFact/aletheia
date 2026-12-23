import { randomUUID } from "crypto";
import { BadRequestException } from "@nestjs/common";
import { Types } from "mongoose";
import type { IHistoryService } from "../interfaces/history.service.interface";
import { MongoHistoryService } from "./mongo/history.service";
import { PostgresHistoryService } from "./postgres/history.service";
import { HistoryType, TargetModel } from "./types/history.enums";
import {
    getTestHistoryModel,
    missingMongoId,
    stopTestMongo,
} from "../tests/mongo-contract-setup";
import { getTestDrizzle, resetTestDrizzle } from "../tests/postgres-setup";
import { WireRecorder } from "../tests/wire";
import { appUser } from "../users/postgres/schema/user.schema";

type Backend = "postgres" | "mongodb";
type Stack = {
    service: IHistoryService;
    /** Returns the user's id. */
    seedUser: (name: string) => Promise<string>;
};

const backends: Array<{
    name: Backend;
    setup: () => Promise<Stack>;
    makeId: () => string;
    /** The form ids take inside a stored list of users. */
    toRef: (id: string) => any;
}> = [
    {
        name: "postgres",
        makeId: () => randomUUID(),
        toRef: (id) => id,
        setup: async () => {
            await resetTestDrizzle();
            const db = await getTestDrizzle();
            return {
                service: new PostgresHistoryService(db),
                seedUser: async (name) => {
                    const [row] = await db
                        .insert(appUser)
                        .values({
                            name,
                            email: `${name}@test.local`,
                            oryId: randomUUID(),
                        })
                        .returning();
                    return row.id;
                },
            };
        },
    },
    {
        name: "mongodb",
        makeId: missingMongoId,
        toRef: (id) => new Types.ObjectId(id),
        setup: async () => {
            const model = await getTestHistoryModel();
            const users = model.db.collection("users");
            await model.deleteMany({});
            await users.deleteMany({});
            return {
                service: new MongoHistoryService(model),
                seedUser: async (name) => {
                    const { insertedId } = await users.insertOne({
                        name,
                        email: `${name}@test.local`,
                    });
                    return String(insertedId);
                },
            };
        },
    },
];

const parity = new WireRecorder();

afterAll(async () => {
    await stopTestMongo();
    parity.assertAll();
    expect(parity.incomplete()).toEqual([]);
});

const m2m = {
    isM2M: true,
    clientId: "client",
    subject: "chatbot",
    scopes: ["write"],
    role: { main: "integration" },
    namespace: "main",
} as any;

describe.each(backends)(
    "history contract: $name",
    ({ name: backend, setup, makeId, toRef }) => {
        let service: IHistoryService;
        let seedUser: Stack["seedUser"];
        let targetId: string;

        beforeEach(async () => {
            ({ service, seedUser } = await setup());
            targetId = makeId();
        }, 60_000);

        const write = async (
            overrides: {
                target?: string;
                model?: TargetModel;
                user?: any;
                type?: HistoryType;
                after?: any;
                before?: any;
                date?: Date;
            } = {}
        ) => {
            const params = service.getHistoryParams(
                overrides.target ?? targetId,
                overrides.model ?? TargetModel.Claim,
                overrides.user,
                overrides.type ?? HistoryType.Update,
                "after" in overrides ? overrides.after : { title: "new" },
                overrides.before
            );
            return service.createHistory({
                ...params,
                ...(overrides.date ? { date: overrides.date } : {}),
            });
        };

        const read = (query: any = {}, model = TargetModel.Claim) =>
            service.getHistoryForTarget(targetId, model, query);

        it("getHistoryParams rejects an id of another format with a 400", () => {
            expect(() =>
                service.getHistoryParams(
                    "not-a-valid-id",
                    TargetModel.Claim,
                    null,
                    HistoryType.Create,
                    {}
                )
            ).toThrow(BadRequestException);
        });

        it("resolves an internal user to its id and name", async () => {
            const userId = await seedUser("Ada");
            await write({ user: userId, before: { title: "old" } });
            const res = await read();
            expect(res).toMatchObject({
                totalChanges: 1,
                totalPages: 1,
                page: 0,
                pageSize: 10,
            });
            const [entry] = res.history as any[];
            expect(Object.keys(entry.user).sort()).toEqual(["_id", "name"]);
            expect(String(entry.user._id)).toBe(userId);
            expect(entry.user.name).toBe("Ada");
            expect(entry.details).toEqual({
                after: { title: "new" },
                before: { title: "old" },
            });
            expect(entry.date).toBeInstanceOf(Date);
            expect(String(entry.targetId)).toBe(targetId);
            parity.record("read:user", backend, res);
        });

        it.each([
            ["an unknown user id", () => makeId()],
            ["an M2M client", () => m2m],
            ["a chatbot id", () => "chatbot-1"],
            ["nobody", () => null],
        ])("returns %s as it was stored", async (label, makeUser) => {
            const user = makeUser();
            await write({ user });
            const res = await read();
            const stored = (res.history[0] as any).user;
            if (typeof user === "string") expect(String(stored)).toBe(user);
            else expect(stored).toEqual(user);
            parity.record(`read:${label}`, backend, res);
        });

        it("returns a list of users as ids, without names", async () => {
            const ids = [await seedUser("Ada"), await seedUser("Grace")];
            await write({ user: ids.map(toRef) });
            const res = await read();
            expect((res.history[0] as any).user.map(String)).toEqual(ids);
            parity.record("read:users", backend, res);
        });

        it("treats an undefined user as nobody", async () => {
            await write();
            const res = await read();
            expect((res.history[0] as any).user ?? null).toBeNull();
        });

        it("scopes to target and model, filters by type, sorts and paginates", async () => {
            const at = (n: number) => new Date(Date.UTC(2024, 0, n));
            await write({ date: at(2), after: { n: 2 } });
            await write({
                date: at(1),
                after: { n: 1 },
                type: HistoryType.Create,
            });
            await write({
                date: at(3),
                after: { isHidden: true, n: 3 },
                type: HistoryType.Hide,
            });
            await write({ model: TargetModel.Personality });
            await write({ target: makeId() });

            const ns = (res: any) =>
                res.history.map((h: any) => h.details.after.n);
            const all = await read();
            expect(ns(all)).toEqual([1, 2, 3]);
            expect(ns(await read({ order: "desc" }))).toEqual([3, 2, 1]);
            parity.record("read:all", backend, all);

            const second = await read({ page: 1, pageSize: 2 });
            expect(ns(second)).toEqual([3]);
            expect(second).toMatchObject({
                totalChanges: 3,
                totalPages: 2,
                page: 1,
                pageSize: 2,
            });
            // Query strings arrive as text.
            expect(ns(await read({ page: "1", pageSize: "1" }))).toEqual([2]);
            const beyond = await read({ page: 9 });
            expect(beyond.history).toEqual([]);
            expect(beyond.totalChanges).toBe(3);

            const typed = await read({
                type: [HistoryType.Create, HistoryType.Update],
            });
            expect(ns(typed)).toEqual([1, 2]);
            expect(typed.totalChanges).toBe(2);
            expect((await read({ type: [] })).totalChanges).toBe(3);
        });

        it("returns an empty page for a target without history", async () => {
            const res = await read();
            expect(res).toEqual({
                history: [],
                totalChanges: 0,
                totalPages: 0,
                page: 0,
                pageSize: 10,
            });
        });

        it("rejects a malformed target id", async () => {
            await expect(
                service.getHistoryForTarget("nope", TargetModel.Claim, {})
            ).rejects.toThrow();
        });

        it("scrubUserReferences severs the link and keeps the entries", async () => {
            const ada = await seedUser("Ada");
            const grace = await seedUser("Grace");
            const at = (n: number) => new Date(Date.UTC(2024, 0, n));
            await write({ user: ada, date: at(1) });
            await write({ user: [ada, grace].map(toRef), date: at(2) });
            await write({ user: grace, date: at(3) });
            await write({ user: m2m, date: at(4) });

            const res = await service.scrubUserReferences(ada);
            expect(res.modifiedCount).toBe(2);
            const after = await read();
            expect(after.totalChanges).toBe(4);
            const users = after.history.map((h: any) => h.user);
            expect(users[0]).toBeNull();
            expect(users[1]).toBeNull();
            expect(users[2].name).toBe("Grace");
            expect(users[3]).toEqual(m2m);
            parity.record("scrub", backend, after);
            expect((await service.scrubUserReferences(ada)).modifiedCount).toBe(
                0
            );
        });

        it("getDescriptionForHide returns the reason of the last hide", async () => {
            const at = (n: number) => new Date(Date.UTC(2024, 0, n));
            const hide = (description: string, n: number) =>
                write({
                    type: HistoryType.Hide,
                    after: { isHidden: true, description },
                    date: at(n),
                });
            await hide("first", 1);
            await hide("second", 3);
            await write({ after: { description: "an update" }, date: at(4) });

            const describe = (content: any) =>
                service.getDescriptionForHide(content, TargetModel.Claim);
            expect(await describe({ _id: targetId, isHidden: true })).toBe(
                "second"
            );
            expect(await describe({ _id: targetId, isHidden: false })).toBe("");
            expect(await describe({ _id: makeId(), isHidden: true })).toBe("");
            expect(await describe({})).toBe("");
        });
    }
);
