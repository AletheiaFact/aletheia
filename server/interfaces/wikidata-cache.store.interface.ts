/** Cached Wikidata answer, keyed by item and language. */
export type WikidataCacheKey = { wikidataId: string; language: string };

/**
 * Storage behind WikidataService's cache. Entries expire
 * WIKIDATA_CACHE_TTL_SECONDS after they were written.
 */
export type IWikidataCacheStore = {
    get(key: WikidataCacheKey): Promise<object | null>;
    /** Keeps an entry that already exists (first write wins). */
    putIfAbsent(key: WikidataCacheKey, props: object): Promise<void>;
};
