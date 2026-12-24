import { Provider } from "@nestjs/common";
import type { IWikidataCacheStore } from "../interfaces/wikidata-cache.store.interface";
import { MongoWikidataCacheStore } from "./mongo/wikidata-cache.store";
import { PostgresWikidataCacheStore } from "./postgres/wikidata-cache.store";
import { createDbServiceProvider } from "../database/db-service.provider";

export const wikidataCacheStoreProvider: Provider =
    createDbServiceProvider<IWikidataCacheStore>(
        "WikidataCacheStore",
        MongoWikidataCacheStore,
        PostgresWikidataCacheStore
    );
