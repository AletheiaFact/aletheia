import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import type {
    IWikidataCacheStore,
    WikidataCacheKey,
} from "../../interfaces/wikidata-cache.store.interface";
import {
    WikidataCache,
    WikidataCacheDocument,
} from "./schemas/wikidata.schema";

// Expiry is the TTL index declared in wikidata.module.ts.
@Injectable()
export class MongoWikidataCacheStore implements IWikidataCacheStore {
    constructor(
        @InjectModel(WikidataCache.name)
        private readonly wikidataCache: Model<WikidataCacheDocument>
    ) {}

    async get({
        wikidataId,
        language,
    }: WikidataCacheKey): Promise<object | null> {
        const entry = await this.wikidataCache
            .findOne({ wikidataId, language })
            .exec();
        return entry ? entry.props : null;
    }

    async putIfAbsent(
        { wikidataId, language }: WikidataCacheKey,
        props: object
    ): Promise<void> {
        await this.wikidataCache.findOneAndUpdate(
            { wikidataId, language },
            { $setOnInsert: { wikidataId, language, props } },
            { upsert: true }
        );
    }
}
