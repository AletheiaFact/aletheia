import { Injectable } from "@nestjs/common";
import type { IWikidataCacheStore } from "../../interfaces/wikidata-cache.store.interface";
import { NotImplementedError } from "../../database/errors";

// Not ported yet: every method fails loudly with a 501 (foundation doc §1.5)
// so the application can boot on Postgres while the ports land.
@Injectable()
export class PostgresWikidataCacheStore implements IWikidataCacheStore {
    get(..._args: any[]): Promise<object | null> {
        return Promise.reject(
            new NotImplementedError("postgres", "WikidataCacheStore.get")
        );
    }

    putIfAbsent(..._args: any[]): Promise<void> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "WikidataCacheStore.putIfAbsent"
            )
        );
    }
}
