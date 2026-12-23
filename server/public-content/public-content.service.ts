import { Injectable } from "@nestjs/common";
import { InjectConnection } from "@nestjs/mongoose";
import { Connection, Types } from "mongoose";
import { isClassificationKey } from "../../lib/classification";
import { NameSpaceEnum } from "../auth/name-space/schemas/name-space.schema";
import { ContentModelEnum, ReviewTaskTypeEnum } from "../types/enums";
import {
    claimPath,
    claimReviewPath,
    eventPath,
    personalityPath,
    sourcePath,
} from "./public-paths";
import {
    PublicClaim,
    PublicPage,
    PublicPersonality,
    PublicReview,
    PublicReviewFilter,
} from "./public-content.types";

type Doc = Record<string, any>;

// Sources saved before namespaces existed have none.
const MAIN_SOURCE = { nameSpace: { $in: [NameSpaceEnum.Main, null] } };

const VISIBLE = { isHidden: { $ne: true }, isDeleted: { $ne: true } };

const byId = (docs: Doc[]) =>
    new Map<string, Doc>(docs.map((doc) => [String(doc._id), doc]));

const present = (ids: unknown[]) => [
    ...new Set(ids.filter(Boolean).map((id) => String(id))),
];

/**
 * What an anonymous visitor, a crawler or a feed reader may see, and at which
 * URL. The sitemap, canonical tags, structured data, feeds, share cards and
 * embeds all ask here, so "public" has a single definition: published, not
 * hidden, not deleted, in the main namespace, and the same for everything the
 * page is built from (claim, personality, sentence, report).
 *
 * Every method runs a fixed number of queries, however many items it returns:
 * related documents are loaded by id in one query per collection.
 *
 * It reads the collections directly because it joins most of them. When a
 * module moves to Postgres, its part of this service must move with it.
 */
@Injectable()
export class PublicContentService {
    constructor(@InjectConnection() private readonly connection: Connection) {}

    async listReviews(
        filter: PublicReviewFilter = {}
    ): Promise<PublicReview[]> {
        const { limit } = filter;
        if (!limit) {
            return this.resolveReviews(await this.findReviews(filter));
        }

        // A review can turn out not to be public only after its claim is
        // loaded, so read in batches until there are enough.
        const batchSize = Math.max(limit * 2, 50);
        const reviews: PublicReview[] = [];
        for (let skip = 0; reviews.length < limit; skip += batchSize) {
            const batch = await this.findReviews(filter, skip, batchSize);
            reviews.push(...(await this.resolveReviews(batch)));
            if (batch.length < batchSize) {
                break;
            }
        }
        return reviews.slice(0, limit);
    }

    async getReview(filter: PublicReviewFilter): Promise<PublicReview | null> {
        if (filter.id && !Types.ObjectId.isValid(filter.id)) {
            return null;
        }
        const [review] = await this.listReviews(filter);
        if (review?.claim) {
            review.claim.appearances = await this.findAppearances(
                review.claim.id
            );
        }
        return review ?? null;
    }

    async listClaims(): Promise<PublicClaim[]> {
        const claims = await this.resolveClaims({});
        return [...claims.values()].map(({ claim }) => claim);
    }

    async getClaim(id: string): Promise<PublicClaim | null> {
        const claims = await this.resolveClaims({
            _id: new Types.ObjectId(id),
        });
        return claims.get(String(id))?.claim ?? null;
    }

    async listPersonalities(): Promise<PublicPage[]> {
        const docs = await this.find("personalities", VISIBLE, {
            slug: 1,
            updatedAt: 1,
        });
        return docs
            .filter(({ slug }) => slug)
            .map(({ _id, slug, updatedAt }) => ({
                id: String(_id),
                path: personalityPath(slug),
                updatedAt,
            }));
    }

    async listEvents(): Promise<PublicPage[]> {
        const docs = await this.find("events", {}, { slug: 1, updatedAt: 1 });
        return docs
            .filter(({ slug }) => slug)
            .map(({ _id, slug, updatedAt }) => ({
                id: String(_id),
                path: eventPath(slug),
                updatedAt,
            }));
    }

    private async findAppearances(claimId: string): Promise<string[]> {
        const sources = await this.find(
            "sources",
            { targetId: new Types.ObjectId(claimId), ...MAIN_SOURCE },
            { href: 1 }
        );
        return sources
            .map(({ href }) => href)
            .filter((href) => /^https?:\/\//i.test(href));
    }

    private find(
        collection: string,
        query: Doc,
        projection: Doc
    ): Promise<Doc[]> {
        return this.connection
            .collection(collection)
            .find(query, { projection })
            .toArray();
    }

    private findByIds(
        collection: string,
        ids: unknown[],
        projection: Doc,
        query: Doc = {}
    ): Promise<Doc[]> {
        const objectIds = present(ids).map((id) => new Types.ObjectId(id));
        return objectIds.length
            ? this.find(
                  collection,
                  { ...query, _id: { $in: objectIds } },
                  projection
              )
            : Promise.resolve([]);
    }

    private findReviews(
        { id, dataHash, claimId }: PublicReviewFilter,
        skip = 0,
        limit = 0
    ): Promise<Doc[]> {
        return this.connection
            .collection("claimreviews")
            .find({
                ...VISIBLE,
                isPublished: true,
                nameSpace: NameSpaceEnum.Main,
                targetModel: {
                    $in: [ReviewTaskTypeEnum.Claim, ReviewTaskTypeEnum.Source],
                },
                ...(id && { _id: new Types.ObjectId(id) }),
                ...(dataHash && { data_hash: dataHash }),
                ...(claimId && { target: new Types.ObjectId(claimId) }),
            })
            .sort({ date: -1, _id: -1 })
            .skip(skip)
            .limit(limit)
            .toArray();
    }

    private async resolveReviews(docs: Doc[]): Promise<PublicReview[]> {
        const claimDocs = docs.filter(
            ({ targetModel }) => targetModel === ReviewTaskTypeEnum.Claim
        );
        const sourceDocs = docs.filter(
            ({ targetModel }) => targetModel === ReviewTaskTypeEnum.Source
        );
        const claimHashes = present(
            claimDocs.map(({ data_hash }) => data_hash)
        );
        const sourceHashes = present(
            sourceDocs.map(({ data_hash }) => data_hash)
        );

        const [reports, claims, sentences, images, sources] = await Promise.all(
            [
                this.findByIds(
                    "reports",
                    docs.map(({ report }) => report),
                    {
                        classification: 1,
                        classificationMethodology: 1,
                        summary: 1,
                    }
                ),
                claimDocs.length
                    ? this.resolveClaims({
                          _id: {
                              $in: present(
                                  claimDocs.map(({ target }) => target)
                              ).map((id) => new Types.ObjectId(id)),
                          },
                      })
                    : new Map<string, ResolvedClaim>(),
                claimHashes.length
                    ? this.find(
                          "sentences",
                          {
                              data_hash: { $in: claimHashes },
                              isDraft: { $ne: true },
                          },
                          { data_hash: 1, content: 1 }
                      )
                    : [],
                claimHashes.length
                    ? this.find(
                          "images",
                          { data_hash: { $in: claimHashes } },
                          { data_hash: 1 }
                      )
                    : [],
                sourceHashes.length
                    ? this.find(
                          "sources",
                          {
                              data_hash: { $in: sourceHashes },
                              ...MAIN_SOURCE,
                          },
                          { data_hash: 1, href: 1 }
                      )
                    : [],
            ]
        );

        const reportById = byId(reports);
        const sentenceByHash = new Map(
            sentences.map((doc) => [doc.data_hash, doc.content])
        );
        const imageHashes = new Set(images.map((doc) => doc.data_hash));
        const hrefByHash = new Map(
            sources.map((doc) => [doc.data_hash, doc.href])
        );

        return docs.flatMap((doc): PublicReview[] => {
            const report = reportById.get(String(doc.report));
            if (!report || !isClassificationKey(report.classification)) {
                return [];
            }
            const base = {
                id: String(doc._id),
                dataHash: doc.data_hash,
                date: doc.date,
                updatedAt: doc.updatedAt ?? doc.date,
                classification: report.classification,
                classificationMethodology: report.classificationMethodology,
                summary: report.summary,
            };

            if (doc.targetModel === ReviewTaskTypeEnum.Source) {
                const href = hrefByHash.get(doc.data_hash);
                return href
                    ? [
                          {
                              ...base,
                              kind: "source",
                              path: sourcePath(doc.data_hash),
                              text: href,
                              sourceHref: href,
                          },
                      ]
                    : [];
            }

            const resolved = claims.get(String(doc.target));
            const claim = resolved?.forPersonality(doc.personality);
            if (!claim) {
                return [];
            }
            const text =
                claim.contentModel === ContentModelEnum.Image
                    ? imageHashes.has(doc.data_hash) && claim.title
                    : sentenceByHash.get(doc.data_hash);
            return text
                ? [
                      {
                          ...base,
                          kind: "claim",
                          path: claimReviewPath(
                              {
                                  id: claim.id,
                                  slug: resolved!.slug,
                                  contentModel: claim.contentModel,
                                  personalitySlug: claim.personality?.slug,
                              },
                              doc.data_hash
                          ),
                          text,
                          claim,
                      },
                  ]
                : [];
        });
    }

    private async resolveClaims(
        query: Doc
    ): Promise<Map<string, ResolvedClaim>> {
        const claims = await this.find(
            "claims",
            { ...query, ...VISIBLE, nameSpace: NameSpaceEnum.Main },
            { slug: 1, personalities: 1, latestRevision: 1, updatedAt: 1 }
        );
        const [personalities, revisions] = await Promise.all([
            this.findByIds(
                "personalities",
                claims.flatMap((claim) => claim.personalities ?? []),
                { name: 1, slug: 1, description: 1 },
                VISIBLE
            ),
            this.findByIds(
                "claimrevisions",
                claims.map(({ latestRevision }) => latestRevision),
                { title: 1, contentModel: 1, date: 1 }
            ),
        ]);
        const personalityById = byId(personalities);
        const revisionById = byId(revisions);

        const resolved = new Map<string, ResolvedClaim>();
        for (const doc of claims) {
            const revision = revisionById.get(String(doc.latestRevision));
            const listed: unknown[] = doc.personalities ?? [];
            const visible = listed
                .map((id) => personalityById.get(String(id)))
                .filter((personality) => personality?.slug)
                .map(toPersonality);
            if (!revision || !doc.slug || (listed.length && !visible.length)) {
                continue;
            }

            const id = String(doc._id);
            const build = (
                personality: PublicPersonality | null
            ): PublicClaim => ({
                id,
                path: claimPath({
                    id,
                    slug: doc.slug,
                    contentModel: revision.contentModel,
                    personalitySlug: personality?.slug,
                }),
                title: revision.title,
                contentModel: revision.contentModel,
                date: revision.date,
                updatedAt: doc.updatedAt,
                personality,
            });
            resolved.set(id, {
                slug: doc.slug,
                claim: build(visible[0] ?? null),
                forPersonality: (personalityId) => {
                    if (!personalityId) {
                        return build(visible[0] ?? null);
                    }
                    const personality = visible.find(
                        (item) => item.id === String(personalityId)
                    );
                    return personality ? build(personality) : null;
                },
            });
        }
        return resolved;
    }
}

interface ResolvedClaim {
    slug: string;
    claim: PublicClaim;
    /** The claim as said by one of its personalities; null if not public. */
    forPersonality: (id?: unknown) => PublicClaim | null;
}

const toPersonality = (doc?: Doc): PublicPersonality => ({
    id: String(doc!._id),
    name: doc!.name,
    slug: doc!.slug,
    description: doc!.description,
});
