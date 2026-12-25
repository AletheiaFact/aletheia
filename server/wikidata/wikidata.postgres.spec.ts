import { WIKIDATA_CACHE_TTL_SECONDS } from "./wikidata.service";
import { PostgresWikidataCacheStore } from "./postgres/wikidata-cache.store";
import { wikidataCache } from "./postgres/schema/wikidata-cache.schema";
import { getTestDrizzle, resetTestDrizzle } from "../tests/postgres-setup";

// Expiry is a TTL index on Mongo and a predicate here.
describe.skipIf(process.env.DB_TYPE !== "postgres")(
    "wikidata cache expiry (postgres-only)",
    () => {
        let db: Awaited<ReturnType<typeof getTestDrizzle>>;
        let store: PostgresWikidataCacheStore;
        const key = { wikidataId: "Q7259", language: "en" };

        const age = (seconds: number) =>
            db.update(wikidataCache).set({
                createdAt: new Date(Date.now() - seconds * 1000),
            });

        beforeEach(async () => {
            await resetTestDrizzle();
            db = await getTestDrizzle();
            store = new PostgresWikidataCacheStore(db);
            await store.putIfAbsent(key, { name: "old" });
        });

        it("serves an entry until the TTL passes", async () => {
            await age(WIKIDATA_CACHE_TTL_SECONDS - 60);
            expect(await store.get(key)).toEqual({ name: "old" });
            await age(WIKIDATA_CACHE_TTL_SECONDS + 60);
            expect(await store.get(key)).toBeNull();
        });

        it("replaces an expired entry and restarts its TTL", async () => {
            await age(WIKIDATA_CACHE_TTL_SECONDS + 60);
            await store.putIfAbsent(key, { name: "new" });
            expect(await store.get(key)).toEqual({ name: "new" });
            expect(await db.select().from(wikidataCache)).toHaveLength(1);
        });
    }
);
