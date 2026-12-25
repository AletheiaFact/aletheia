import { randomUUID } from "crypto";
import type { IStateEventService } from "../interfaces/state-event.service.interface";
import { MongoStateEventService } from "./mongo/state-event.service";
import { PostgresStateEventService } from "./postgres/state-event.service";
import { stateEvent } from "./postgres/schema/state-event.schema";
import { TypeModel } from "./types/state-event.enums";
import {
    getTestStateEventModel,
    missingMongoId,
    stopTestMongo,
} from "../tests/mongo-contract-setup";
import { getTestDrizzle, resetTestDrizzle } from "../tests/postgres-setup";
import { ParityRecorder } from "../tests/parity";

type Backend = "postgres" | "mongodb";

const backends: Array<{
    name: Backend;
    setup: () => Promise<{
        service: IStateEventService;
        count: () => Promise<number>;
    }>;
    makeId: () => string;
}> = [
    {
        name: "postgres",
        makeId: () => randomUUID(),
        setup: async () => {
            await resetTestDrizzle();
            const db = await getTestDrizzle();
            return {
                service: new PostgresStateEventService(db),
                count: async () => (await db.select().from(stateEvent)).length,
            };
        },
    },
    {
        name: "mongodb",
        makeId: missingMongoId,
        setup: async () => {
            const model = await getTestStateEventModel();
            await model.deleteMany({});
            return {
                service: new MongoStateEventService(model),
                count: () => model.countDocuments().exec(),
            };
        },
    },
];

// `id` is a virtual on the Mongo document, a column on Postgres.
const parity = new ParityRecorder({ dropKeys: ["id"] });

afterAll(async () => {
    await stopTestMongo();
    parity.assertAll();
    expect(parity.incomplete()).toEqual([]);
});

describe.each(backends)(
    "state-event contract: $name",
    ({ name: backend, setup, makeId }) => {
        let service: IStateEventService;
        let count: () => Promise<number>;

        beforeEach(async () => {
            ({ service, count } = await setup());
        }, 60_000);

        it("getStateEventParams defaults to a final event without a task", () => {
            const claimId = makeId();
            expect(
                service.getStateEventParams(claimId, TypeModel.Claim)
            ).toEqual({
                claimId,
                type: "claim",
                draft: false,
                taskId: null,
                date: expect.any(Date),
            });
        });

        it("createStateEvent stores a claim event", async () => {
            const claimId = makeId();
            const created = await service.createStateEvent(
                service.getStateEventParams(claimId, TypeModel.Claim)
            );
            expect(created._id).toBeDefined();
            expect(String(created.claimId)).toBe(claimId);
            expect(created).toMatchObject({ type: "claim", draft: false });
            expect(created.taskId ?? null).toBeNull();
            expect(await count()).toBe(1);
            parity.record("claim", backend, created);
        });

        it("createStateEvent stores a draft task event", async () => {
            const taskId = makeId();
            const created = await service.createStateEvent(
                service.getStateEventParams(
                    makeId(),
                    TypeModel.Reported,
                    true,
                    taskId
                )
            );
            expect(String(created.taskId)).toBe(taskId);
            expect(created).toMatchObject({ type: "reported", draft: true });
            parity.record("task", backend, created);
        });
    }
);
