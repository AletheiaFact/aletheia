import { Inject, Injectable } from "@nestjs/common";
import { and, eq, gt, lte, sql } from "drizzle-orm";
import type {
    IWikidataCacheStore,
    WikidataCacheKey,
} from "../../interfaces/wikidata-cache.store.interface";
import { DRIZZLE } from "../../database/postgres/postgres.provider";
import type { DrizzleClient } from "../../database/postgres/connection";
import { WIKIDATA_CACHE_TTL_SECONDS } from "../wikidata.service";
import { wikidataCache } from "./schema/wikidata-cache.schema";

// Entries created before this moment count as absent.
const expiry = sql`now() - make_interval(secs => ${sql.raw(
    String(WIKIDATA_CACHE_TTL_SECONDS)
)})`;

@Injectable()
export class PostgresWikidataCacheStore implements IWikidataCacheStore {
    constructor(@Inject(DRIZZLE) private readonly db: DrizzleClient) {}

    async get({
        wikidataId,
        language,
    }: WikidataCacheKey): Promise<object | null> {
        const [row] = await this.db
            .select({ props: wikidataCache.props })
            .from(wikidataCache)
            .where(
                and(
                    eq(wikidataCache.wikidataId, wikidataId),
                    eq(wikidataCache.language, language),
                    gt(wikidataCache.createdAt, expiry)
                )
            )
            .limit(1);
        return row?.props ?? null;
    }

    // An expired row still holds the unique key, so it is overwritten in place.
    async putIfAbsent(
        { wikidataId, language }: WikidataCacheKey,
        props: object
    ): Promise<void> {
        await this.db
            .insert(wikidataCache)
            .values({ wikidataId, language, props })
            .onConflictDoUpdate({
                target: [wikidataCache.wikidataId, wikidataCache.language],
                set: { props, createdAt: sql`now()`, updatedAt: sql`now()` },
                setWhere: lte(wikidataCache.createdAt, expiry),
            });
    }
}
