import { Model } from "mongoose";
import {
    BadRequestException,
    Injectable,
    Logger,
    Optional,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectModel } from "@nestjs/mongoose";
import { z } from "zod";
import {
    WikidataCache,
    WikidataCacheDocument,
} from "./schemas/wikidata.schema";

const axios = require("axios");

const languageVariantMap: Record<string, string> = {
    "pt-br": "pt",
};

const WIKIMEDIA_HEADERS = {
    "User-Agent":
        "Aletheia/1.0 (https://github.com/AletheiaFact/aletheia; contato@aletheiafact.org)",
};

/**
 * Default Wikimedia endpoints. `wikidata.api_url` and
 * `wikidata.commons_api_url` in config.yaml override them; the e2e config
 * points both at the mock server Cypress starts
 * (`cypress/plugins/wikimediaMock.ts`).
 */
export const DEFAULT_WIKIDATA_API_URL = "https://www.wikidata.org/w/api.php";
export const DEFAULT_COMMONS_API_URL =
    "https://commons.wikimedia.org/w/api.php";

/**
 * Wikimedia can answer slowly or not at all. A personality page must not
 * wait on it for long, because the data from Wikidata is optional.
 */
const WIKIMEDIA_TIMEOUT_MS = 10000;

/**
 * The cache keeps an entry for this long (TTL index on `createdAt`, set in
 * `wikidata.module.ts`). Wikidata labels and images change slowly, and each
 * refetch counts against the Wikimedia rate limit.
 */
export const WIKIDATA_CACHE_TTL_SECONDS = 7 * 24 * 60 * 60;

/**
 * A valid `wbgetentities` answer always has an `entities` object. When
 * Wikimedia rate-limits or fails, it can send a plain-text page or an
 * `{ error }` object instead. That is not data about the entity, so it must
 * not be cached.
 */
const WbGetEntitiesResponseSchema = z.object({
    entities: z.record(z.string(), z.unknown()),
});

export class WikidataUnavailableError extends Error {
    constructor(wikidataId: string, reason: string) {
        super(`Wikidata gave no usable answer for ${wikidataId}: ${reason}`);
        this.name = "WikidataUnavailableError";
    }
}

const SUPPORTED_LANGUAGES = ["pt", "en", "pt-br"] as const;
type SupportedLanguage = typeof SUPPORTED_LANGUAGES[number];

export interface WikidataParamsInput {
    wikidataId: string;
    language?: string;
}

export interface WikidataParams {
    wikidataId: string;
    language: SupportedLanguage;
}

export const WikidataParamsSchema = z.object({
    wikidataId: z
        .string()
        .regex(/^Q\d+$/, "WikidataId must be in format Q followed by numbers"),
    language: z
        .string()
        .optional()
        .transform((val) => {
            if (!val) return "en" as SupportedLanguage;
            return SUPPORTED_LANGUAGES.includes(val as SupportedLanguage)
                ? (val as SupportedLanguage)
                : ("en" as SupportedLanguage);
        })
        .default("en" as SupportedLanguage),
});

export interface WikidataProperties {
    name?: string;
    description?: string;
    isAllowedProp?: boolean;
    isMissing?: boolean;
    image?: string;
    wikipedia?: string;
    avatar?: string;
    twitterAccounts: string[];
}

export interface WikibaseEntity {
    name: string;
    description?: string;
    wikidata: string;
    aliases?: string[];
    matchedAlias?: string | null;
}

interface WikibaseSearchResult {
    id: string;
    label?: string;
    description?: string;
    aliases?: string[];
}

@Injectable()
export class WikidataService {
    private readonly logger = new Logger(WikidataService.name);

    constructor(
        @InjectModel(WikidataCache.name)
        private wikidataCache: Model<WikidataCacheDocument>,
        @Optional() private readonly configService?: ConfigService
    ) {}

    private get wikidataApiUrl(): string {
        return (
            this.configService?.get<string>("wikidata.api_url") ||
            DEFAULT_WIKIDATA_API_URL
        );
    }

    private get commonsApiUrl(): string {
        return (
            this.configService?.get<string>("wikidata.commons_api_url") ||
            DEFAULT_COMMONS_API_URL
        );
    }

    /**
     * Fetches Wikidata properties from cache or API
     * @param params - Wikidata parameters (accepts flexible input)
     * @returns Wikidata properties object
     */
    async fetchProperties(
        params: WikidataParamsInput
    ): Promise<WikidataProperties> {
        const validatedParams = this.parseParams(params);

        const wikidataCache = await this.wikidataCache
            .findOne({
                wikidataId: validatedParams.wikidataId,
                language: validatedParams.language,
            })
            .exec();

        if (!wikidataCache) {
            // Throws WikidataUnavailableError when Wikimedia does not answer
            // with entity data, so a failed request is never cached.
            const props = await this.requestProperties(validatedParams);
            await this.wikidataCache.findOneAndUpdate(
                {
                    wikidataId: validatedParams.wikidataId,
                    language: validatedParams.language,
                },
                {
                    $setOnInsert: {
                        ...validatedParams,
                        props: this.withoutEmptyKeys(props),
                    },
                },
                { upsert: true }
            );
            return props;
        }

        return this.withoutEmptyKeys(wikidataCache.props as WikidataProperties);
    }

    /**
     * Validates the id and language. An invalid id is a caller error (400);
     * callers already validate ids, so this only replaces a type cast.
     */
    private parseParams(input: WikidataParamsInput): WikidataParams {
        const parsed = WikidataParamsSchema.safeParse(input);
        if (!parsed.success) {
            throw new BadRequestException("Invalid Wikidata id");
        }
        return parsed.data as WikidataParams;
    }

    /**
     * Drops undefined and null keys. The Mongo driver stores undefined as
     * null in the Mixed `props` path, and a null read back from the cache
     * would overwrite the stored name or description when merged.
     */
    private withoutEmptyKeys(props: WikidataProperties): WikidataProperties {
        return Object.fromEntries(
            Object.entries(props ?? {}).filter(
                ([, value]) => value !== undefined && value !== null
            )
        ) as unknown as WikidataProperties;
    }

    /**
     * Whether a Wikidata item can back a personality: "ok" (exists, allowed
     * type), "deleted" or "not_allowed_type". Throws when Wikidata gives no
     * usable answer, so a caller never treats "unknown" as "ok".
     *
     * Callers must validate the id format (Q followed by digits) first: an
     * invalid id makes WikidataParamsSchema throw a ZodError (a 500).
     * Creation and relink pass `{ fresh: true }` so they never rely on a
     * cached answer (an item cached as ok and deleted since must be refused).
     */
    async checkItem(
        wikidataId: string,
        language: string = "pt",
        options: { fresh?: boolean } = {}
    ): Promise<{
        status: "ok" | "deleted" | "not_allowed_type";
        props: WikidataProperties;
    }> {
        let props: WikidataProperties;
        if (options.fresh) {
            // Fetch first: a failed request throws and leaves the cache as it
            // was. On success this language's entry is replaced, and the other
            // languages are dropped so none keeps an older answer.
            const params = this.parseParams({ wikidataId, language });
            props = await this.requestProperties(params);
            await this.wikidataCache.findOneAndUpdate(
                { wikidataId: params.wikidataId, language: params.language },
                { $set: { ...params, props: this.withoutEmptyKeys(props) } },
                { upsert: true }
            );
            await this.wikidataCache
                .deleteMany({
                    wikidataId: params.wikidataId,
                    language: { $ne: params.language },
                })
                .exec();
        } else {
            props = await this.fetchProperties({ wikidataId, language });
        }
        if (props.isMissing) {
            return { status: "deleted", props };
        }
        if (props.isAllowedProp !== true) {
            return { status: "not_allowed_type", props };
        }
        return { status: "ok", props };
    }

    /** Drops every cached language of an item, so the next read refetches. */
    async clearCache(wikidataId: string): Promise<void> {
        await this.wikidataCache.deleteMany({ wikidataId }).exec();
    }

    /**
     * Requests Wikidata properties from the Wikidata API
     * @param params - Validated Wikidata parameters
     * @returns Wikidata properties object
     */
    async requestProperties(
        params: WikidataParams
    ): Promise<WikidataProperties> {
        const data = await this.wikimediaGet(this.wikidataApiUrl, {
            action: "wbgetentities",
            ids: params.wikidataId,
            format: "json",
            formatversion: "2",
        });
        const parsed = WbGetEntitiesResponseSchema.safeParse(data);
        if (!parsed.success) {
            throw new WikidataUnavailableError(
                params.wikidataId,
                "response has no entities"
            );
        }
        return this.extractProperties(
            this.pickEntity(parsed.data.entities, params.wikidataId),
            params.language
        );
    }

    /**
     * Wikidata follows a redirect (a merged item) and keys the answer by the
     * target id, not by the id we asked for. We ask for one id, so the only
     * entity in the answer is the one we want.
     */
    private pickEntity(
        entities: Record<string, unknown>,
        wikidataId: string
    ): unknown {
        if (entities[wikidataId]) {
            return entities[wikidataId];
        }
        const values = Object.values(entities);
        return values.length === 1 ? values[0] : undefined;
    }

    /**
     * Single exit point for HTTP calls to Wikimedia, so tests can stub it.
     */
    protected async wikimediaGet(
        url: string,
        params: Record<string, string | number>
    ): Promise<unknown> {
        const { data } = await axios.get(url, {
            params,
            headers: WIKIMEDIA_HEADERS,
            timeout: WIKIMEDIA_TIMEOUT_MS,
        });
        return data;
    }

    /**
     * Extracts properties from Wikidata entity response
     * @param wikidata - Wikidata entity object (can be any structure)
     * @param language - Language code for labels and descriptions
     * @returns Extracted Wikidata properties
     */
    async extractProperties(
        wikidata: any,
        language: string = "en"
    ): Promise<WikidataProperties> {
        const wikidataProps: WikidataProperties = {
            name: undefined,
            description: undefined,
            isAllowedProp: undefined,
            image: undefined,
            wikipedia: undefined,
            avatar: undefined,
            twitterAccounts: [],
        };
        if (!wikidata) {
            return wikidataProps;
        }
        // A deleted item comes back as { id, missing: "" }: there is nothing
        // to extract. The flag lets creation refuse it (checkItem); reads keep
        // showing the stored personality.
        if (wikidata.missing !== undefined) {
            return { ...wikidataProps, isMissing: true };
        }

        // Get label for the personality name
        wikidataProps.name = this.extractValue(wikidata, "labels", language);

        // Get description for the personality description
        wikidataProps.description = this.extractValue(
            wikidata,
            "descriptions",
            language
        );

        const siteLinkName = this.getSiteLinkName(language);

        if (wikidata?.sitelinks && wikidata?.sitelinks[siteLinkName]) {
            const wikiLang = siteLinkName.match(/^(.*)wiki$/)?.[1];
            const wikiTitle = wikidata.sitelinks[siteLinkName].title;
            if (wikiLang && wikiTitle) {
                wikidataProps.wikipedia = `https://${wikiLang.replace(
                    "_",
                    "-"
                )}.wikipedia.org/wiki/${encodeURI(wikiTitle)}`;
            }
        }

        if (!wikidata.claims) {
            return wikidataProps;
        }

        /**
         * Q5 = Human
         * Q891723 = Public Companies
         * Q1153191 = Online newspaper
         * Q7188 = Government
         */
        const allowedInstances = ["Q5", "Q891723", "Q1153191", "Q7188"];
        /**
         * Relation of type constraints
         * https://www.wikidata.org/wiki/Q21503252
         */
        const hasP31Claims =
            wikidata.claims?.P31 && wikidata.claims?.P31?.length > 0;
        if (hasP31Claims) {
            // "no value" and "unknown value" claims have no datavalue.
            const isAllowedProp = wikidata.claims.P31.some((claim: any) =>
                allowedInstances.includes(claim?.mainsnak?.datavalue?.value?.id)
            );

            wikidataProps.isAllowedProp = isAllowedProp;
        } else {
            wikidataProps.isAllowedProp = false;
        }

        // Extract image if it exists
        const wikidataPropImage = wikidata.claims?.P18 || wikidata.claims?.P154;
        const fileName = wikidataPropImage?.[0]?.mainsnak?.datavalue?.value;
        if (typeof fileName === "string") {
            wikidataProps.image = await this.getCommonsThumbURL(fileName, 400);
            wikidataProps.avatar = await this.getCommonsThumbURL(fileName, 100);
        }
        // Extract Twitter accounts if they exist
        if (Array.isArray(wikidata.claims.P2002)) {
            wikidata.claims.P2002.forEach((claim: any) => {
                const twitterAccount = claim?.mainsnak?.datavalue?.value;
                if (typeof twitterAccount === "string") {
                    wikidataProps.twitterAccounts.push(twitterAccount);
                }
            });
        }

        return wikidataProps;
    }

    /**
     * Gets the site link name for Wikipedia based on language
     * @param language - Language code
     * @returns Wiki site link name (e.g., 'ptwiki', 'enwiki')
     */
    getSiteLinkName(language: string): string {
        if (languageVariantMap[language]) {
            language = languageVariantMap[language];
        }
        return `${language}wiki`;
    }

    /**
     * Extracts a value from Wikidata entity for a specific property and language
     * @param wikidata - Wikidata entity object
     * @param property - Property name to extract (e.g., 'labels', 'descriptions')
     * @param language - Language code
     * @returns Extracted value or undefined
     */
    extractValue(
        wikidata: any,
        property: string,
        language: string
    ): string | undefined {
        if (!wikidata[property]) {
            return;
        }
        const languageFallback =
            wikidata[property] && wikidata[property][language]
                ? language
                : "en";
        return (
            wikidata[property][languageFallback] &&
            wikidata[property][languageFallback].value
        );
    }

    async queryWikibaseEntities(
        query: string,
        language: string = "en",
        includeAliases: boolean = true
    ): Promise<WikibaseEntity[]> {
        // Suggestions are optional: when Wikidata fails (an HTTP error, a
        // rate-limit page or an error object), the search still answers from
        // our database, with no suggestions.
        let data: any;
        try {
            data = await this.wikimediaGet(this.wikidataApiUrl, {
                action: "wbsearchentities",
                search: query,
                format: "json",
                errorformat: "plaintext",
                uselang: language,
                language,
                type: "item",
                origin: "*",
            });
        } catch (error) {
            this.logger.warn(
                `Wikidata search failed for "${query}": ${
                    error instanceof Error ? error.message : String(error)
                }`
            );
            return [];
        }

        const search: WikibaseSearchResult[] = Array.isArray(data?.search)
            ? data.search
            : [];

        return search.flatMap((searchResult: WikibaseSearchResult) => {
            if (!searchResult.label) {
                return [];
            }

            const result: WikibaseEntity = {
                name: searchResult.label,
                description: searchResult.description,
                wikidata: searchResult.id,
            };

            if (includeAliases) {
                const aliases = searchResult.aliases || [];
                const matchedAlias = aliases.find((alias) =>
                    alias.toLowerCase().includes(query.toLowerCase())
                );
                result.aliases = aliases;
                result.matchedAlias = matchedAlias || null;
            }

            return [result];
        });
    }

    /**
     * Gets the thumbnail URL from Wikimedia Commons. A deleted file gives
     * undefined. A failed request throws, so the caller does not cache a
     * result that is only missing its image because Commons was down.
     * @param imageTitle - Title of the image on Commons
     * @param imageSize - Desired image width in pixels
     * @returns Thumbnail URL or undefined
     */
    async getCommonsThumbURL(
        imageTitle: string,
        imageSize: number
    ): Promise<string | undefined> {
        const data: any = await this.wikimediaGet(this.commonsApiUrl, {
            action: "query",
            titles: `File:${imageTitle}`,
            prop: "imageinfo",
            iiprop: "url",
            iiurlwidth: imageSize,
            format: "json",
            formatversion: "2",
        });
        const thumburl = data?.query?.pages?.[0]?.imageinfo?.[0]?.thumburl;
        return typeof thumburl === "string" ? thumburl : undefined;
    }
}
