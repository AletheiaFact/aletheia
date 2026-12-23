import {
    Inject,
    Injectable,
    Logger,
    NotFoundException,
    Scope,
} from "@nestjs/common";
import mongoose, {
    LeanDocument,
    Model,
    Types,
    UpdateWriteOpResult,
} from "mongoose";
import {
    ClaimReview,
    ClaimReviewDocument,
} from "./schemas/claim-review.schema";
import { InjectModel } from "@nestjs/mongoose";
import { targetIdFilter } from "../../common/target-id-filter";
import { UtilService } from "../../util";
import {
    HistoryType,
    TargetModel,
} from "../../history/mongo/schemas/history.schema";
import { PerformedBy } from "../../history/types/history.interfaces";
import { ISoftDeletedModel } from "mongoose-softdelete-typescript";
import { ReportDocument } from "../../report/mongo/schemas/report.schema";
import type { ISentenceService } from "../../interfaces/sentence.service.interface";
import { REQUEST } from "@nestjs/core";
import type { BaseRequest } from "../../types";
import type { IImageService } from "../../interfaces/image.service.interface";
import {
    ContentModelEnum,
    ReportModelEnum,
    ReviewTaskTypeEnum,
} from "../../types/enums";
import { NameSpaceEnum } from "../../auth/name-space/mongo/schemas/name-space.schema";
import { EditorParseService } from "../../editor-parse/editor-parse.service";
import { WikidataService } from "../../wikidata/wikidata.service";
import { toError } from "../../util/error-handling";
import {
    IlistAll,
    IListAllQuery,
    ReviewListFilters,
    ClaimReviewAggregated,
    ClaimReviewList,
    listAllData,
} from "../types/claim-review.interfaces";
import { mapAggregateToRecord } from "../../util/mongo-utils";
import { accentInsensitiveRegex } from "../../util/regex.util";
import { DEFAULT_METHODOLOGY } from "../../../lib/classification-methodology";
import type { IHistoryService } from "../../interfaces/history.service.interface";
import type { IClaimReviewService } from "../../interfaces/claim-review.service.interface";

@Injectable({ scope: Scope.REQUEST })
export class MongoClaimReviewService implements IClaimReviewService {
    private readonly logger = new Logger(MongoClaimReviewService.name);

    constructor(
        @Inject(REQUEST) private req: BaseRequest,
        @InjectModel(ClaimReview.name)
        private ClaimReviewModel: Model<ClaimReviewDocument> &
            ISoftDeletedModel<ClaimReviewDocument>,
        @Inject("HistoryService") private historyService: IHistoryService,
        private util: UtilService,
        @Inject("SentenceService") private sentenceService: ISentenceService,
        @Inject("ImageService")
        private imageService: IImageService,
        private editorParseService: EditorParseService,
        private wikidata: WikidataService
    ) {}

    async listAll(params: IlistAll): Promise<ClaimReviewList> {
        const { filters } = params;
        const sharedPipeline = await this.createSharedPipeline(
            params.query,
            params.mainTopicId,
            filters
        );
        const basePipeline = filters?.contentModel?.length
            ? [
                  ...sharedPipeline,
                  {
                      $match: {
                          "target.latestRevision.contentModel": {
                              $in: filters.contentModel,
                          },
                      },
                  },
              ]
            : sharedPipeline;

        const [total, data, contentModelCounts] = await Promise.all([
            this.countReviews(basePipeline),
            this.findReviews(basePipeline, params),
            // Counted without the content type filter so every option keeps
            // its number while one is selected.
            params.withContentModelCounts
                ? this.countByContentModel(sharedPipeline)
                : undefined,
        ]);

        return {
            data,
            total,
            ...(contentModelCounts && { contentModelCounts }),
        };
    }

    async count(params: {
        query: IListAllQuery;
        topicId?: string;
    }): Promise<number> {
        const basePipeline = await this.createSharedPipeline(
            params.query,
            params.topicId
        );

        return this.countReviews(basePipeline);
    }

    private async createSharedPipeline(
        query: IListAllQuery,
        topicId?: string,
        filters: ReviewListFilters = {}
    ): Promise<any[]> {
        let initialMatch: any = {
            ...query,
            targetModel: ReviewTaskTypeEnum.Claim,
        };

        if (filters.personality) {
            initialMatch.personality = new Types.ObjectId(filters.personality);
        }

        if (filters.startDate || filters.endDate) {
            initialMatch.date = {
                ...(filters.startDate && { $gte: new Date(filters.startDate) }),
                ...(filters.endDate && { $lte: new Date(filters.endDate) }),
            };
        }

        if (topicId) {
            const [sentenceHashes, imageHashes] = await Promise.all([
                this.sentenceService.getHashesByTopic(topicId),
                this.imageService.getHashesByTopic(topicId),
            ]);

            const validHashes = [...sentenceHashes, ...imageHashes];

            initialMatch.data_hash = { $in: validHashes };
        }

        return [
            ...this.buildClaimReviewBasePipeline(initialMatch, query),
            ...this.buildFilterStages(filters),
        ];
    }

    private buildFilterStages(filters: ReviewListFilters): any[] {
        const stages: any[] = [];
        const { classification, classificationMethodology, q } = filters;

        if (classification?.length || classificationMethodology || q) {
            stages.push({
                $lookup: {
                    from: "reports",
                    localField: "report",
                    foreignField: "_id",
                    pipeline: [
                        {
                            $project: {
                                classification: 1,
                                classificationMethodology: 1,
                                summary: 1,
                            },
                        },
                    ],
                    as: "reportFields",
                },
            });
        }

        if (classification?.length) {
            stages.push({
                $match: {
                    "reportFields.classification": { $in: classification },
                },
            });
        }

        if (classificationMethodology) {
            // Reports saved before methodologies existed are aletheia.
            const methodologies =
                classificationMethodology === DEFAULT_METHODOLOGY
                    ? [classificationMethodology, null]
                    : [classificationMethodology];
            stages.push({
                $match: {
                    "reportFields.classificationMethodology": {
                        $in: methodologies,
                    },
                },
            });
        }

        if (q) {
            const text = {
                $regex: accentInsensitiveRegex(q),
                $options: "i",
            };
            stages.push(
                {
                    $lookup: {
                        from: "sentences",
                        localField: "data_hash",
                        foreignField: "data_hash",
                        pipeline: [{ $project: { content: 1 } }],
                        as: "sentenceFields",
                    },
                },
                {
                    $match: {
                        $or: [
                            { "sentenceFields.content": text },
                            { "target.latestRevision.title": text },
                            { "personality.name": text },
                            { "reportFields.summary": text },
                        ],
                    },
                }
            );
        }

        return stages;
    }

    private async countByContentModel(
        basePipeline: any[]
    ): Promise<Record<string, number>> {
        const counts = await this.ClaimReviewModel.aggregate([
            ...basePipeline,
            {
                $group: {
                    _id: "$target.latestRevision.contentModel",
                    count: { $sum: 1 },
                },
            },
        ]);
        return mapAggregateToRecord<number>(counts, "count");
    }

    private async findReviews(
        basePipeline: any[],
        params: IlistAll
    ): Promise<listAllData[]> {
        const { page, pageSize, order, latest = false } = params;
        const sort = latest ? { date: -1 } : { _id: order === "asc" ? 1 : -1 };

        const pipeline = [
            ...basePipeline,
            { $sort: sort },
            { $skip: page * pageSize },
            { $limit: pageSize },
        ];

        const reviews = await this.ClaimReviewModel.aggregate(pipeline);
        const data = await Promise.all(
            reviews.map(async (review: ClaimReviewAggregated) =>
                this.postProcess(review)
            )
        );

        return data;
    }

    private async countReviews(basePipeline: any[]): Promise<number> {
        const pipeline = [...basePipeline, { $count: "totalCount" }];

        const countResult = await this.ClaimReviewModel.aggregate(pipeline);
        return countResult[0]?.totalCount || 0;
    }

    private buildClaimReviewBasePipeline(
        match: any,
        query: IListAllQuery
    ): any[] {
        const pipeline: any[] = [
            { $match: match },
            {
                $lookup: {
                    from: "claims",
                    let: { claimId: "$target" },
                    pipeline: [
                        { $match: { $expr: { $eq: ["$_id", "$$claimId"] } } },
                        { $match: { isDeleted: false } },
                    ],
                    as: "target",
                },
            },
            { $unwind: "$target" },
            {
                $lookup: {
                    from: "claimrevisions",
                    localField: "target.latestRevision",
                    foreignField: "_id",
                    as: "target.latestRevision",
                },
            },
            {
                $unwind: {
                    path: "$target.latestRevision",
                    preserveNullAndEmptyArrays: true,
                },
            },
            {
                $lookup: {
                    from: "personalities",
                    localField: "personality",
                    foreignField: "_id",
                    as: "personality",
                },
            },
            {
                $unwind: {
                    path: "$personality",
                    preserveNullAndEmptyArrays: true,
                },
            },
        ];

        if (!query?.isHidden) {
            pipeline.push({
                $match: {
                    $or: [
                        { personality: { $exists: false } },
                        { "personality.isHidden": { $ne: true } },
                    ],
                },
            });
        }

        return pipeline;
    }

    async listDailyClaimReviews(query: Record<string, any>) {
        const pipeline = this.ClaimReviewModel.find({
            ...query,
            targetModel: ReviewTaskTypeEnum.Claim,
        })
            .sort({ _id: 1 })
            .populate({
                path: "target",
                model: "Claim",
                populate: {
                    path: "latestRevision",
                    model: "ClaimRevision",
                },
                match: {
                    isDeleted: false,
                },
            })
            .populate({
                path: "report",
                model: "Report",
                match: {
                    isDeleted: false,
                },
            });

        const personalityPopulateOptions: any = {
            path: "personality",
            model: "Personality",
            match: {
                isDeleted: false,
            },
        };

        if (!query.isHidden) {
            personalityPopulateOptions.match = {
                $or: [
                    { personality: { $exists: false } },
                    { isHidden: { $ne: true } },
                ],
            };
        }

        const claimReviews = await pipeline
            .populate(personalityPopulateOptions)
            .exec();

        return Promise.all(
            claimReviews.map(async (review: any) => this.postProcess(review))
        );
    }

    async agreggateClassification(match: any) {
        const claimReviews = await this.ClaimReviewModel.find(match).populate({
            path: "target",
            model: "Claim",
            match: {
                "claim.isHidden": false,
                "claim.isDeleted": false,
            },
        });

        return this.sortReviewStats(claimReviews);
    }

    async getReviewStatsByClaimId(claimId: string | Types.ObjectId) {
        const reviews = await this.ClaimReviewModel.find({
            target: claimId,
            isDeleted: false,
            isPublished: true,
            isHidden: false,
            nameSpace: this.req.params.namespace || NameSpaceEnum.Main,
        });
        const sortedReviews = this.sortReviewStats(reviews);
        return this.util.formatStats(sortedReviews);
    }

    async findAllReviewsForCascadeDelete(claimId: string) {
        const query = {
            target: new Types.ObjectId(claimId),
            nameSpace: this.req.params.namespace || NameSpaceEnum.Main,
        };

        return await this.ClaimReviewModel.find(query).lean();
    }

    /**
     * get all personality claim claimIDs
     * @param claimId claim Id
     * @returns
     */
    async getReviewClassificationCountsByClaimId(
        claimId: string | Types.ObjectId
    ) {
        const classificationCounts: Record<string, number> = {};
        const claimReviews = await this.ClaimReviewModel.find({
            target: claimId,
            isDeleted: false,
            isPublished: true,
            isHidden: false,
            nameSpace: this.req.params.namespace || NameSpaceEnum.Main,
        });

        claimReviews.forEach((review) => {
            const key = JSON.stringify({
                data_hash: review.data_hash,
                classification: review.report.classification,
                classificationMethodology:
                    review.report.classificationMethodology,
            });
            classificationCounts[key] = (classificationCounts[key] || 0) + 1;
        });

        return Object.entries(classificationCounts).map(([key, count]) => {
            const { data_hash, classification, classificationMethodology } =
                JSON.parse(key);
            return {
                _id: {
                    data_hash,
                    classification: [classification],
                    classificationMethodology,
                },
                count: count as number,
            };
        });
    }

    /**
     * This function creates a new claim review.
     * Also creates a History Module that tracks creation of claim reviews.
     * @param claimReview ClaimReviewBody received of the client.
     * @param data_hash unique claim review task hash
     * @param reportModel FactChecking or InformativeNews
     * @returns Return a new claim review object.
     */
    async create(claimReview: any, data_hash: string, reportModel: string) {
        if (claimReview.personality) {
            claimReview.personality = new Types.ObjectId(
                claimReview.personality
            );
        }

        if (claimReview.target) {
            claimReview.target = new Types.ObjectId(claimReview.target);
        }

        claimReview.usersId = claimReview.report.usersId.map(
            (userId: string) => {
                return new Types.ObjectId(userId);
            }
        );
        claimReview.report = new Types.ObjectId(claimReview.report._id);
        claimReview.data_hash = data_hash;
        claimReview.reportModel = reportModel;
        claimReview.date = new Date();
        const newClaimReview = new this.ClaimReviewModel(claimReview);
        newClaimReview.isPublished = true;
        newClaimReview.isPartialReview = claimReview.isPartialReview;

        const history = this.historyService.getHistoryParams(
            newClaimReview._id,
            TargetModel.ClaimReview,
            claimReview.usersId,
            HistoryType.Create,
            newClaimReview
        );

        await this.historyService.createHistory(history as any);

        return newClaimReview.save();
    }

    getById(claimReviewId: string) {
        return this.ClaimReviewModel.findById(claimReviewId)
            .populate("claims", "_id title")
            .populate("sources", "_id href classification")
            .exec();
    }

    async getReviewByDataHash(
        data_hash: string
    ): Promise<LeanDocument<ClaimReviewDocument> | null> {
        const claimReview = await this.ClaimReviewModel.findOne({ data_hash })
            .populate("report")
            .lean();

        if (claimReview?.report) {
            claimReview.report = await this.getHtmlFromSchema(
                claimReview?.report,
                claimReview?.reportModel
            );
        }

        return claimReview;
    }

    async getReport(match: {
        personality: any;
        claim: any;
        data_hash: string;
    }): Promise<LeanDocument<ReportDocument> | undefined> {
        const claimReview = await this.ClaimReviewModel.findOne({
            personality: match.personality,
            target: match.claim,
            targetModel: TargetModel.Claim,
            data_hash: match.data_hash,
        }).lean();

        return claimReview?.report;
    }

    /**
     * This function does a soft deletion, doesn't delete claim review in DataBase,
     * but omit its in the front page
     * Also creates a History Module that tracks deletion of claim reviews.
     * @param claimReviewId claimId Claim id which wants to delete
     * @returns Returns the claim review with the param isDeleted equal to true
     */
    async delete(claimReviewId: string) {
        // This line may cause a false positive in sonarCloud because if we remove the await, we cannot iterate through the results
        const claimReview = await this.getById(claimReviewId);
        if (!claimReview) {
            throw new NotFoundException();
        }

        const history = this.historyService.getHistoryParams(
            claimReview._id,
            TargetModel.ClaimReview,
            claimReview.usersId as mongoose.Types.ObjectId[] as PerformedBy,
            HistoryType.Delete,
            null,
            claimReview
        );
        await this.historyService.createHistory(history as any);
        return this.ClaimReviewModel.softDelete({ _id: claimReviewId });
    }

    async hideOrUnhideReview(
        _id: string,
        hide: boolean,
        description?: string
    ): Promise<UpdateWriteOpResult> {
        const review = await this.getById(_id);
        if (!review) {
            throw new NotFoundException();
        }
        const newReview = {
            ...review.toObject(),
            ...{
                report: review?.report?._id,
                isHidden: hide,
                description: hide ? description : undefined,
            },
        };

        const before = { isHidden: !hide };
        const after = hide
            ? { isHidden: hide, description }
            : { isHidden: hide };

        const history = this.historyService.getHistoryParams(
            newReview._id as string,
            TargetModel.ClaimReview,
            this.req.user?._id,
            hide ? HistoryType.Hide : HistoryType.Unhide,
            after,
            before
        );
        await this.historyService.createHistory(history as any);

        return this.ClaimReviewModel.updateOne({ _id: review._id }, newReview);
    }

    private async postProcess(review: any) {
        const { data_hash, report } = review;
        const personality = await this.personalityPostProcess(
            review.personality
        );

        const nameSpace =
            this.req.params.namespace ||
            this.req.query.nameSpace ||
            NameSpaceEnum.Main;
        const claim = {
            contentModel: review.target.latestRevision.contentModel,
            date: review.target.latestRevision.date,
            slug: review.target.latestRevision.slug,
            title: review.target.latestRevision.title,
            claimId: review.target.latestRevision.claimId,
        };

        const isContentImage = claim.contentModel === ContentModelEnum.Image;
        const isContentDebate = claim.contentModel === ContentModelEnum.Debate;
        const isContentInformativeNews =
            claim.contentModel === ContentModelEnum.Unattributed;

        const content = isContentImage
            ? await this.imageService.getByDataHash(data_hash)
            : await this.sentenceService.getByDataHash(data_hash);

        let reviewHref =
            nameSpace !== NameSpaceEnum.Main
                ? `/${nameSpace}/claim/${review.target.latestRevision.claimId}`
                : `/claim/${review.target.latestRevision.claimId}`;

        if (isContentInformativeNews) {
            reviewHref =
                nameSpace !== NameSpaceEnum.Main
                    ? `/${nameSpace}/claim/${review.target.slug}`
                    : `/claim/${review.target.slug}`;
        }

        if (personality) {
            reviewHref =
                nameSpace !== NameSpaceEnum.Main
                    ? `/${nameSpace}/personality/${personality?.slug}/claim/${review.target.slug}`
                    : `/personality/${personality?.slug}/claim/${review.target.slug}`;
        }

        reviewHref += isContentImage
            ? `/image/${data_hash}`
            : `/sentence/${data_hash}`;
        if (isContentDebate) {
            reviewHref =
                nameSpace !== NameSpaceEnum.Main
                    ? `/${nameSpace}/personality/${personality?.slug}/claim/${review.target.slug}/sentence/${data_hash}`
                    : `/personality/${personality?.slug}/claim/${review.target.slug}/sentence/${data_hash}`;
        }

        return {
            content,
            personality,
            reviewHref,
            claim,
            report,
        };
    }

    private sortReviewStats(claimReviews: ClaimReviewDocument[]) {
        const classificationCounts = claimReviews.reduce(
            (acc: Record<string, number>, review: ClaimReviewDocument) => {
                const classification = review.report.classification;
                acc[classification] = (acc[classification] || 0) + 1;
                return acc;
            },
            {}
        );

        return Object.entries(classificationCounts)
            .sort((a, b) => (b[1] as number) - (a[1] as number))
            .map(([classification, count]) => ({
                _id: [classification],
                count: count as number,
            }));
    }
    getHtmlFromSchema(schema: any, reportModel: string) {
        const htmlContent = this.editorParseService.schema2html(
            schema,
            reportModel as ReportModelEnum
        );
        return {
            ...schema,
            ...htmlContent,
        };
    }

    /**
     * Adds Wikidata data (label, image) to the personality of a review.
     * Wikidata is optional: a personality without a Wikidata id, with a
     * deleted or retyped item, or a failed request keeps its stored fields,
     * so one personality never hides the review or fails the review list.
     */
    async personalityPostProcess(personality: any) {
        if (!personality?.wikidata) {
            return personality;
        }
        try {
            const wikidataExtract = await this.wikidata.fetchProperties({
                wikidataId: personality.wikidata,
                language: this.req.language || "en",
            });

            if (wikidataExtract.isAllowedProp === false) {
                return personality;
            }

            const definedWikidataFields = Object.fromEntries(
                Object.entries(wikidataExtract).filter(
                    ([, value]) => value !== undefined
                )
            );
            return { ...personality, ...definedWikidataFields };
        } catch (error) {
            this.logger.error(
                `Wikidata fetch failed for personality ${personality._id} ` +
                    `(wikidataId: ${personality.wikidata}): ${
                        toError(error).message
                    }`
            );
            return personality;
        }
    }

    /**
     * Fetches the total count of claim reviews for multiple topics concurrently.
     * Respects the complex base pipeline and lookup constraints by batching via data_hash.
     * @param topicIds - Array of unique topic IDs.
     * @param query - The base query filters (e.g., isHidden, isDeleted).
     * @param topicToHashesMap - Um dicionário mapeando cada topicId para o seu array de hashes (Sentences + Images).
     * @returns A dictionary mapping each topic ID to its respective review count.
     */
    async getBatchCountsByTopics(
        topicIds: string[],
        query: IListAllQuery,
        topicToHashesMap: Record<string, string[]>
    ): Promise<Record<string, number>> {
        if (!topicIds || topicIds.length === 0) {
            this.logger.debug(
                "No topic IDs provided for batch claim review counts."
            );
            return {};
        }

        try {
            const allValidHashes = [
                ...new Set(Object.values(topicToHashesMap).flat()),
            ];

            if (allValidHashes.length === 0) {
                this.logger.debug(
                    "No valid hashes found for the provided topics."
                );
                return topicIds.reduce(
                    (acc, topicId) => ({ ...acc, [topicId]: 0 }),
                    {}
                );
            }

            const initialMatch = {
                ...query,
                targetModel: ReviewTaskTypeEnum.Claim,
                data_hash: { $in: allValidHashes },
            };

            const basePipeline = this.buildClaimReviewBasePipeline(
                initialMatch,
                query
            );

            const pipeline = [
                ...basePipeline,
                {
                    $group: {
                        _id: "$data_hash",
                        count: { $sum: 1 },
                    },
                },
            ];

            const aggregatedCounts = await this.ClaimReviewModel.aggregate(
                pipeline
            );

            const hashCountMap = mapAggregateToRecord<number>(
                aggregatedCounts,
                "count"
            );

            const result: Record<string, number> = {};

            for (const topicId of topicIds) {
                const hashesForThisTopic = topicToHashesMap[topicId] || [];
                result[topicId] = hashesForThisTopic.reduce(
                    (sum, hash) => sum + (hashCountMap[hash] || 0),
                    0
                );
            }

            return result;
        } catch (error) {
            const stackTrace =
                error instanceof Error ? error.stack : String(error);
            this.logger.error(
                `Failed to fetch batch claim review counts`,
                stackTrace
            );
            throw error;
        }
    }

    async cascadeUpdateDataHash(
        oldHash: string,
        newHash: string,
        claimId: mongoose.Types.ObjectId | string,
        session: mongoose.ClientSession
    ): Promise<number> {
        const result = await this.ClaimReviewModel.updateMany(
            {
                data_hash: oldHash,
                target: targetIdFilter(claimId),
                targetModel: "Claim",
            },
            { $set: { data_hash: newHash } },
            { session }
        );
        return result.modifiedCount ?? 0;
    }
}
