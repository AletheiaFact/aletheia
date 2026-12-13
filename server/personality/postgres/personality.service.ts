import { Injectable, Inject, Logger, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type {
    IPersonalityService,
    PersonalityRef,
} from "../../interfaces/personality.service.interface";
import {
    IPersonality,
    ICombinedListResult,
    IFindAllOptions,
    IFindAllResult,
} from "../../interfaces/personality.interface";
import { DRIZZLE } from "../../database/postgres/postgres.provider";
import type { DrizzleClient } from "../../database/postgres/connection";
import { NotImplementedError } from "../../database/errors";
import { DuplicateKeyError } from "../../database/errors";
import { toError } from "../../util/error-handling";
import { rethrowUniqueViolation } from "../../database/postgres/unique-violation";
import { eq, and, sql, desc, asc } from "drizzle-orm";
import {
    deriveSlug,
    defaultDescription,
    extractClaimWithTextSummary,
    wikidataCreationError,
    wikidataUnavailableError,
    isExpectedCreationFailure,
    isCreationConflict,
    diffEditableFields,
    storedPersonalityView,
    usableAiWikidataId,
} from "../shared/personality.rules";
import type { WikidataCreationStatus } from "../shared/personality.rules";
import { personality } from "./schema/personality.schema";
import type {
    PersonalityInsert,
    PersonalityRow,
} from "./schema/personality.schema";
import { escapeRegex } from "../../util/regex.util";
import { WikidataService } from "../../wikidata/wikidata.service";

const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (id: unknown) => typeof id === "string" && UUID_RE.test(id);

export function toPersonalityEntity(row: PersonalityRow): IPersonality {
    return { ...row, _id: row.id } as unknown as IPersonality;
}

@Injectable()
export class PostgresPersonalityService implements IPersonalityService {
    private readonly logger = new Logger("PersonalityService");

    constructor(
        @Inject(DRIZZLE) private readonly db: DrizzleClient,
        private readonly wikidata: WikidataService,
        private readonly configService: ConfigService
    ) {}

    /**
     * Boundary mapper: converts a raw Postgres row into the IPersonality shape
     * every caller expects. Critically, it exposes `_id` (Mongo-parity id field
     * the frontend reads) while preserving the native row fields. Every return
     * path MUST go through this — never return a raw row cast `as IPersonality`,
     * because that hides the missing `_id`.
     */
    private toEntity(row: PersonalityRow): IPersonality {
        return toPersonalityEntity(row);
    }

    /**
     * SQLSTATE 23505 on the Wikidata id is a lost race or a held id: the
     * same 409 `in_use` the creation rule answers. Any other unique
     * violation maps to the neutral DuplicateKeyError (shared infra).
     */
    private rethrowMapped(error: unknown): never {
        try {
            rethrowUniqueViolation(error, "personality");
        } catch (mapped) {
            if (
                mapped instanceof DuplicateKeyError &&
                mapped.fields.includes("wikidata")
            ) {
                throw wikidataCreationError("in_use");
            }
            throw mapped;
        }
    }

    /**
     * Checks that a Wikidata item can back a personality and returns its
     * data. Throws 400 (deleted / not an allowed type), 409 (used by another
     * personality) or 503 (Wikidata unavailable: never create unchecked). The
     * check bypasses the cache so a stale entry cannot let a deleted item
     * through.
     */
    private async loadCreatableItem(
        wikidataId: string,
        {
            excludePersonalityId,
            includeDeleted = false,
        }: { excludePersonalityId?: string; includeDeleted?: boolean } = {}
    ) {
        let checked;
        try {
            checked = await this.wikidata.checkItem(wikidataId, "pt", {
                fresh: true,
            });
        } catch (error) {
            this.logger.error(
                `Wikidata check failed for ${wikidataId}: ${
                    toError(error).message
                }`
            );
            throw wikidataUnavailableError();
        }
        let status: WikidataCreationStatus = checked.status;
        // A label with only non-Latin characters (Hebrew, Han...) has an
        // empty slug, so it cannot back a personality either.
        if (status === "ok" && !deriveSlug(checked.props.name ?? "")) {
            status = "no_label";
        }
        if (status === "ok") {
            // Relink and the AI path (includeDeleted): a soft-deleted holder
            // blocks too, to match Mongo, whose unique index covers deleted
            // rows (the Postgres partial index does not). Admin creation:
            // only active holders block; a deleted holder is restored by
            // create().
            const [inUse] = await this.db
                .select({ id: personality.id })
                .from(personality)
                .where(
                    and(
                        eq(personality.wikidata, wikidataId),
                        includeDeleted
                            ? undefined
                            : eq(personality.isDeleted, false)
                    )
                )
                .limit(1);
            if (inUse && inUse.id !== excludePersonalityId) status = "in_use";
        }
        const error = wikidataCreationError(status);
        if (error) throw error;
        return checked.props;
    }

    async getWikidataEntities(regex: string, language: string): Promise<any> {
        return this.wikidata.queryWikibaseEntities(regex, language, false);
    }
    async getWikidataList(regex: string, language: string): Promise<string[]> {
        const entities = await this.getWikidataEntities(regex, language);
        return entities.map((e: any) => e.wikidata);
    }
    async listAll(
        page: number,
        pageSize: number,
        order: string,
        query: any,
        _language: string,
        withSuggestions: boolean,
        _filter?: any
    ): Promise<IPersonality[]> {
        // Guard unsupported surface loudly (no silent scope reduction):
        // random ordering ($sample), wikidata suggestions merging, and
        // Mongo-shaped query filters beyond isDeleted/isHidden all depend on
        // pieces that land in later phases. NOTE: rows are returned without
        // the Mongo impl's postProcess enrichment (claim/review stats) —
        // deferred until claim + claim-review are ported (Phases 2-3).
        if (order === "random") {
            throw new NotImplementedError("postgres", "listAll(order=random)");
        }
        if (withSuggestions) {
            throw new NotImplementedError(
                "postgres",
                "listAll(withSuggestions)"
            );
        }
        const unsupportedKeys = Object.keys(query ?? {}).filter(
            (k) => k !== "isDeleted" && k !== "isHidden"
        );
        if (unsupportedKeys.length > 0) {
            throw new NotImplementedError(
                "postgres",
                `listAll(query.${unsupportedKeys.join(",query.")})`
            );
        }

        const conditions = [eq(personality.isDeleted, false)];
        if (query?.isHidden !== undefined) {
            conditions.push(eq(personality.isHidden, Boolean(query.isHidden)));
        }
        const orderBy =
            order === "asc"
                ? asc(personality.createdAt)
                : desc(personality.createdAt);

        const base = this.db
            .select()
            .from(personality)
            .where(and(...conditions))
            .orderBy(orderBy)
            .offset(page * pageSize);
        // Mongo's limit(0) means "no limit" (live caller: sitemap passes
        // pageSize=0); Postgres LIMIT 0 would return zero rows, so only apply
        // a LIMIT for a positive pageSize.
        const rows = pageSize > 0 ? await base.limit(pageSize) : await base;
        return rows.map((r) => this.toEntity(r));
    }
    /**
     * Creates a personality from a Wikidata item. Name and description come
     * from Wikidata, never from the client. A soft-deleted personality with
     * the same item is restored instead. The AI path does not come through
     * here, so it never undoes an admin deletion. Writes no history, as for
     * hide/unhide today.
     */
    async create({ wikidata }: { wikidata: string }): Promise<IPersonality> {
        const [deleted] = await this.db
            .select()
            .from(personality)
            .where(
                and(
                    eq(personality.wikidata, wikidata),
                    eq(personality.isDeleted, true)
                )
            )
            .limit(1);
        if (deleted) {
            // Intentionally restores without a Wikidata check: reads tolerate
            // a dead item and the stored data is kept.
            try {
                const [restored] = await this.db
                    .update(personality)
                    .set({
                        isDeleted: false,
                        deletedAt: null,
                        updatedAt: new Date(),
                    })
                    .where(eq(personality.id, deleted.id))
                    .returning();
                return this.toEntity(restored);
            } catch (error) {
                this.rethrowMapped(error);
            }
        }

        return this.insertFromItem(
            wikidata,
            await this.loadCreatableItem(wikidata)
        );
    }

    /** Inserts a new personality from an item `loadCreatableItem` accepted. */
    private async insertFromItem(
        wikidata: string,
        props: { name?: string; description?: string }
    ): Promise<IPersonality> {
        const name = props.name as string;
        const values: PersonalityInsert = {
            name,
            slug: deriveSlug(name),
            description: defaultDescription(name, props.description),
            wikidata,
            isHidden: false,
        };
        try {
            const [row] = await this.db
                .insert(personality)
                .values(values)
                .returning();
            return this.toEntity(row);
        } catch (error) {
            this.rethrowMapped(error);
        }
    }
    async getDeletedPersonalityByWikidata(wikidata: string) {
        const [row] = await this.db
            .select()
            .from(personality)
            .where(
                and(
                    eq(personality.wikidata, wikidata),
                    eq(personality.isDeleted, true)
                )
            )
            .limit(1);
        return row ? this.toEntity(row) : null;
    }
    /**
     * Finds or creates a personality for an AI identification result.
     *
     * With a usable Wikidata id the item decides who the person is: the slug
     * is compared with the Wikidata label, not with the AI's spelling, and a
     * personality that holds another id is never returned or changed.
     *
     * Returns null, and creates nothing, when the AI gives no Wikidata id,
     * or the item is deleted, of another type, or held only by a soft-deleted
     * personality (and no personality has the AI's name). When another
     * request wins a race for the id, returns the personality that holds it.
     * Throws 503 when Wikidata is unavailable, so the AI step fails before
     * its fingerprint is stored and can be redelivered. The caller records a
     * null result as unmatched.
     */
    async findOrCreatePersonality(data: {
        name: string;
        wikidata?: { id?: string; label?: string; description?: string };
    }): Promise<IPersonality | null> {
        const wikidataId = usableAiWikidataId(data.wikidata?.id);
        if (!wikidataId) {
            const match = await this.findActiveBySlug(deriveSlug(data.name));
            return match ? this.toEntity(match) : null;
        }

        const existing = await this.findActiveByWikidata(wikidataId);
        if (existing) return this.toEntity(existing);

        let props;
        try {
            props = await this.loadCreatableItem(wikidataId, {
                includeDeleted: true,
            });
        } catch (error) {
            return this.resolveUnusableItem(data.name, wikidataId, error);
        }

        const namesake = await this.findActiveBySlug(
            deriveSlug(props.name as string)
        );
        try {
            if (namesake && !namesake.wikidata) {
                return await this.attachWikidata(namesake.id, wikidataId);
            }
            return await this.insertFromItem(wikidataId, props);
        } catch (error) {
            return this.resolveUnusableItem(data.name, wikidataId, error);
        }
    }

    private async findActiveBySlug(slug: string) {
        // A name with no Latin characters has an empty slug: no match.
        if (!slug) return undefined;
        const [row] = await this.db
            .select()
            .from(personality)
            .where(
                and(
                    eq(personality.slug, slug),
                    eq(personality.isDeleted, false)
                )
            )
            .limit(1);
        return row;
    }

    private async attachWikidata(
        id: string,
        wikidataId: string
    ): Promise<IPersonality> {
        try {
            const [updated] = await this.db
                .update(personality)
                .set({ wikidata: wikidataId, updatedAt: new Date() })
                .where(eq(personality.id, id))
                .returning();
            return this.toEntity(updated);
        } catch (error) {
            this.rethrowMapped(error);
        }
    }

    /**
     * The AI's id cannot be used. A lost race answers the winner; otherwise
     * a personality with the AI's name is the match, unless it holds another
     * Wikidata id (another person). 503 and unexpected errors propagate.
     */
    private async resolveUnusableItem(
        name: string,
        wikidataId: string,
        error: unknown
    ): Promise<IPersonality | null> {
        if (!isExpectedCreationFailure(error)) throw error;
        if (isCreationConflict(error)) {
            const holder = await this.findActiveByWikidata(wikidataId);
            if (holder) return this.toEntity(holder);
        }
        this.logger.warn(
            `Not using Wikidata item ${wikidataId} for "${name}": ${
                toError(error).message
            }`
        );
        const namesake = await this.findActiveBySlug(deriveSlug(name));
        return namesake && !namesake.wikidata ? this.toEntity(namesake) : null;
    }

    private async findActiveByWikidata(wikidataId: string) {
        const [row] = await this.db
            .select()
            .from(personality)
            .where(
                and(
                    eq(personality.wikidata, wikidataId),
                    eq(personality.isDeleted, false)
                )
            )
            .limit(1);
        return row;
    }
    async getById(
        id: PersonalityRef,
        _options?: { language?: string; nameSpace?: string }
    ): Promise<IPersonality> {
        const idStr =
            typeof id === "string" ? id : (id as any)._id ?? (id as any).id;
        const [row] = await this.db
            .select()
            .from(personality)
            .where(
                and(eq(personality.id, idStr), eq(personality.isDeleted, false))
            )
            .limit(1);
        if (!row) {
            throw new NotFoundException(`Personality not found: ${idStr}`);
        }
        return this.toEntity(row);
    }
    async getPersonalityBySlug(
        query: any,
        _language?: string
    ): Promise<IPersonality> {
        const slug = typeof query === "string" ? query : query.slug;
        const [row] = await this.db
            .select()
            .from(personality)
            .where(
                and(
                    eq(personality.slug, slug),
                    eq(personality.isDeleted, false)
                )
            )
            .limit(1);
        if (!row) {
            throw new NotFoundException(
                `Personality not found by slug: ${slug}`
            );
        }
        return this.toEntity(row);
    }
    getClaimsByPersonalitySlug(_query: any, _language?: string): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "getClaimsByPersonalitySlug")
        );
    }
    postProcess(_personality: any, _language?: string): Promise<any> {
        // Not DB-agnostic: the Mongo impl calls `this.getReviewStats(...)`
        // (which queries claim-review) and `this.extractClaimWithTextSummary`
        // (which expects claim shapes). Both are cross-collection methods that
        // throw on the postgres backend until claim/claim-review are ported.
        // Re-enable this once those dependencies are available.
        return Promise.reject(
            new NotImplementedError("postgres", "postProcess")
        );
    }
    getReviewStats(_id: string): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "getReviewStats")
        );
    }
    /**
     * Admin edit of the stored fields. Never changes the slug (links to the
     * personality, its claims and reports keep working). A new Wikidata id
     * must pass the creation rule; both cache entries are cleared so the page
     * shows the new item at once. Writes no history, as for hide/unhide
     * today.
     */
    async update(
        id: string,
        body: { name?: string; description?: string; wikidata?: string }
    ): Promise<IPersonality> {
        if (!isUuid(id)) {
            throw new NotFoundException(`Personality not found: ${id}`);
        }
        const [stored] = await this.db
            .select()
            .from(personality)
            .where(
                and(eq(personality.id, id), eq(personality.isDeleted, false))
            )
            .limit(1);
        if (!stored)
            throw new NotFoundException(`Personality not found: ${id}`);

        const changes = diffEditableFields(stored, body);
        if (Object.keys(changes).length === 0) return this.toEntity(stored);

        if (changes.wikidata) {
            await this.loadCreatableItem(changes.wikidata, {
                excludePersonalityId: id,
                includeDeleted: true,
            });
        }

        let row: PersonalityRow | undefined;
        try {
            [row] = await this.db
                .update(personality)
                .set({ ...changes, updatedAt: new Date() })
                .where(
                    and(
                        eq(personality.id, id),
                        eq(personality.isDeleted, false)
                    )
                )
                .returning();
        } catch (error) {
            this.rethrowMapped(error);
        }
        if (!row) throw new NotFoundException(`Personality not found: ${id}`);

        if (changes.wikidata) {
            if (stored.wikidata) {
                await this.wikidata.clearCache(stored.wikidata);
            }
            await this.wikidata.clearCache(changes.wikidata);
        }
        return this.toEntity(row);
    }

    /**
     * Stored fields for the admin edit form, with what Wikidata currently
     * provides, so the form never shows the Wikidata-merged values.
     */
    async getStored(id: string) {
        if (!isUuid(id)) {
            throw new NotFoundException(`Personality not found: ${id}`);
        }
        const [stored] = await this.db
            .select()
            .from(personality)
            .where(
                and(eq(personality.id, id), eq(personality.isDeleted, false))
            )
            .limit(1);
        if (!stored)
            throw new NotFoundException(`Personality not found: ${id}`);

        let check:
            | Awaited<ReturnType<WikidataService["checkItem"]>>
            | "unavailable"
            | null = null;
        if (stored.wikidata) {
            try {
                check = await this.wikidata.checkItem(stored.wikidata, "pt");
            } catch {
                check = "unavailable";
            }
        }
        return storedPersonalityView(stored, check);
    }
    async hideOrUnhidePersonality(
        id: string,
        isHidden: boolean,
        _description: string
    ) {
        // History writes are deferred until HistoryService is ported (see
        // docs/postgres-migration-foundation.md §7 — added back in the phase
        // that ports HistoryService).
        const patch: Record<string, any> = { isHidden, updatedAt: new Date() };
        const [row] = await this.db
            .update(personality)
            .set(patch)
            .where(
                and(eq(personality.id, id), eq(personality.isDeleted, false))
            )
            .returning();
        if (!row) throw new NotFoundException(`Personality not found: ${id}`);
        return this.toEntity(row);
    }
    async delete(id: string): Promise<void> {
        const patch: Record<string, any> = {
            isDeleted: true,
            deletedAt: new Date(),
            updatedAt: new Date(),
        };
        await this.db
            .update(personality)
            .set(patch)
            .where(
                and(eq(personality.id, id), eq(personality.isDeleted, false))
            );
    }
    async count(query?: any): Promise<number> {
        // Mongo parity: countDocuments().where({ ...query, isDeleted: false,
        // isHidden: query.isHidden || false }) — hidden rows are never counted
        // unless explicitly requested. Any other filter key (e.g. the
        // Mongo-shaped `name` regex from verifyInputsQuery) is unsupported
        // here until combinedListAll is ported — fail loud, not silently.
        const unsupportedKeys = Object.keys(query ?? {}).filter(
            (k) => k !== "isDeleted" && k !== "isHidden"
        );
        if (unsupportedKeys.length > 0) {
            throw new NotImplementedError(
                "postgres",
                `count(query.${unsupportedKeys.join(",query.")})`
            );
        }
        const [{ c }] = await this.db
            .select({ c: sql<number>`count(*)::int` })
            .from(personality)
            .where(
                and(
                    eq(personality.isDeleted, false),
                    eq(personality.isHidden, Boolean(query?.isHidden))
                )
            );
        return c;
    }
    extractClaimWithTextSummary(claims: any): any {
        return extractClaimWithTextSummary(claims);
    }
    verifyInputsQuery(query: any): any {
        // Ported verbatim from the Mongo impl. The returned shape is a Mongo
        // find filter (uses `$regex` / `$options`); consumers on the postgres
        // backend treat the regex form as opaque metadata until a postgres-
        // native query interpreter is wired up. Pure helper, no DB access.
        const queryInputs: any = {};
        if (query.name) {
            (queryInputs as Record<string, unknown>).name = {
                $regex: escapeRegex(query.name),
                $options: "i",
            };
        }
        queryInputs.isHidden = query?.isHidden || false;
        queryInputs.isDeleted = false;
        return queryInputs;
    }
    combinedListAll(_query: any): Promise<ICombinedListResult> {
        return Promise.reject(
            new NotImplementedError("postgres", "combinedListAll")
        );
    }
    async findAll(opts: IFindAllOptions): Promise<IFindAllResult> {
        const { searchText, pageSize, skippedDocuments } = opts;
        const skip = skippedDocuments ?? 0;
        const configured = Number(
            this.configService.get<number>("db.postgres.fuzzy_threshold")
        );
        // Coerced to a finite number so it can be safely inlined below —
        // Postgres `SET` does not accept bind parameters ($1), so the value
        // must be a literal, not a placeholder.
        const threshold = Number.isFinite(configured) ? configured : 0.3;

        // Mongo parity: findAll always excludes hidden AND deleted rows
        // ($match: { isHidden: false, isDeleted: false }) — it feeds public
        // search results.
        const visible = and(
            eq(personality.isDeleted, false),
            eq(personality.isHidden, false)
        );
        const where = searchText
            ? and(visible, sql`${personality.name} % ${searchText}`)
            : visible;

        const order = searchText
            ? sql`similarity(${personality.name}, ${searchText}) DESC`
            : desc(personality.createdAt);

        // Run inside a transaction so `SET LOCAL` and both queries share one
        // pooled connection (a plain `SET` could land on a different connection
        // than the query under a real pg.Pool). SET LOCAL is txn-scoped, so it
        // auto-resets and never leaks to the next user of the pooled connection.
        // The single transaction also gives rows + count a consistent snapshot.
        return this.db.transaction(async (tx) => {
            if (searchText) {
                await tx.execute(
                    sql.raw(
                        `SET LOCAL pg_trgm.similarity_threshold = ${threshold}`
                    )
                );
            }

            const rows = await tx
                .select()
                .from(personality)
                .where(where)
                .orderBy(order)
                .limit(pageSize)
                .offset(skip);

            const [{ c: totalRows }] = await tx
                .select({ c: sql<number>`count(*)::int` })
                .from(personality)
                .where(where);

            return {
                totalRows,
                processedPersonalities: rows.map((r) => this.toEntity(r)),
            };
        });
    }
}
