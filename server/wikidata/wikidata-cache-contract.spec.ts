import type { IWikidataCacheStore } from "../interfaces/wikidata-cache.store.interface";
import { MongoWikidataCacheStore } from "./mongo/wikidata-cache.store";
import { PostgresWikidataCacheStore } from "./postgres/wikidata-cache.store";
import {
    getTestWikidataCacheModel,
    stopTestMongo,
} from "../tests/mongo-contract-setup";
import { getTestDrizzle, resetTestDrizzle } from "../tests/postgres-setup";
import { ParityRecorder } from "../tests/parity";

type Backend = "postgres" | "mongodb";

const backends: Array<{
    name: Backend;
    setup: () => Promise<IWikidataCacheStore>;
}> = [
    {
        name: "postgres",
        setup: async () => {
            await resetTestDrizzle();
            return new PostgresWikidataCacheStore(await getTestDrizzle());
        },
    },
    {
        name: "mongodb",
        setup: async () => {
            const model = await getTestWikidataCacheModel();
            await model.deleteMany({});
            return new MongoWikidataCacheStore(model);
        },
    },
];

const parity = new ParityRecorder();

afterAll(async () => {
    await stopTestMongo();
    parity.assertAll();
    expect(parity.incomplete()).toEqual([]);
});

describe.each(backends)(
    "wikidata cache contract: $name",
    ({ name: backend, setup }) => {
        let store: IWikidataCacheStore;
        const key = { wikidataId: "Q7259", language: "en" };

        beforeEach(async () => {
            store = await setup();
        }, 60_000);

        it("get misses on an unknown item", async () => {
            expect(await store.get(key)).toBeNull();
        });

        it("putIfAbsent then get returns the props", async () => {
            const props = {
                name: "Ada Lovelace",
                aliases: ["Augusta Ada King"],
                isAllowedProp: true,
                avatar: undefined,
            };
            await store.putIfAbsent(key, props);
            const cached = await store.get(key);
            expect(cached).toMatchObject({
                name: "Ada Lovelace",
                aliases: ["Augusta Ada King"],
                isAllowedProp: true,
            });
            parity.record("get", backend, cached);
        });

        it("keeps the entry that already exists", async () => {
            await store.putIfAbsent(key, { name: "first" });
            await store.putIfAbsent(key, { name: "second" });
            expect(await store.get(key)).toEqual({ name: "first" });
        });

        it("keys by item and language", async () => {
            await store.putIfAbsent(key, { name: "en" });
            await store.putIfAbsent({ ...key, language: "pt" }, { name: "pt" });
            expect(await store.get({ ...key, language: "pt" })).toEqual({
                name: "pt",
            });
            expect(await store.get(key)).toEqual({ name: "en" });
            expect(await store.get({ ...key, wikidataId: "Q1" })).toBeNull();
        });
    }
);
