import { Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import { ParserService } from "../../parser/parser.service";
import type { ISourceService } from "../../../interfaces/source.service.interface";
import { SourceTargetModel } from "../../../source/mongo/schemas/source.schema";
import {
    ClaimRevision,
    ClaimRevisionDocument,
} from "./schemas/claim-revision.schema";
import { ContentModelEnum } from "../../../types/enums";
import type { IImageService } from "../../../interfaces/image.service.interface";
import { DebateService } from "../../types/debate/debate.service";
import { UtilService } from "../../../util";
import { parserInput } from "../../shared/speech-content";
import { IFindAllOptions } from "../../../interfaces/personality.interface";
import type { ClaimContentRef } from "../../../interfaces/claim-revision.service.interface";

@Injectable()
export class MongoClaimRevisionService {
    private readonly optionsToUpdate: { new: boolean; upsert: boolean };
    private readonly logger = new Logger(MongoClaimRevisionService.name);

    constructor(
        @InjectModel(ClaimRevision.name)
        private readonly ClaimRevisionModel: Model<ClaimRevisionDocument>,
        @Inject("SourceService")
        private readonly sourceService: ISourceService,
        private readonly parserService: ParserService,
        @Inject("ImageService")
        private readonly imageService: IImageService,
        private readonly debateService: DebateService,
        private readonly util: UtilService
    ) {
        this.optionsToUpdate = {
            new: true,
            upsert: true,
        };
    }

    async getRevision(match: Record<string, any>) {
        try {
            return await this.ClaimRevisionModel.findOne(match)
                .populate("personalities")
                .populate("content")
                .lean();
        } catch {
            throw new NotFoundException();
        }
    }

    /** get ClaimRevision by ID */
    async getRevisionById(id: string) {
        try {
            return await this.ClaimRevisionModel.findById(id)
                .populate("personalities")
                .populate("content")
                .lean();
        } catch {
            throw new NotFoundException();
        }
    }
    /**
     *
     * @param claimId an unique claim id
     * @param claim Claim Content
     * @returns Save the claimRevision in database
     */
    async create(claimId: any, claim: Record<string, any>) {
        claim.claimId = claimId;

        const newClaimRevision = new this.ClaimRevisionModel(claim);
        const newclaimRevisionId = new Types.ObjectId(newClaimRevision._id);

        this.logger.debug(
            `Creating claim revision — claimId=${claimId} revisionId=${newclaimRevisionId} contentModel=${claim.contentModel}`
        );

        try {
            newClaimRevision.contentId = await this._createContentModel(
                claim,
                newclaimRevisionId
            );

            await this._createSources(claim.sources, claimId);
            const claimRevisionSaved = await newClaimRevision.save();
            this.logger.log(
                `Claim revision saved — claimId=${claimId} revisionId=${claimRevisionSaved._id} contentId=${claimRevisionSaved.contentId}`
            );
            return claimRevisionSaved;
        } catch (error) {
            const err = error as Error;
            this.logger.error(
                `Failed to create claim revision — claimId=${claimId} contentModel=${claim.contentModel}: ${err.message}`,
                err.stack
            );
            throw error;
        }
    }

    async findAll({
        searchText,
        pageSize,
        skippedDocuments,
        nameSpace,
    }: IFindAllOptions) {
        const aggregationPipeline = [
            {
                $search: {
                    index: "claimrevisions_fields",
                    text: {
                        query: searchText,
                        path: "title",
                        fuzzy: {
                            maxEdits: 1, // Using maxEdits: 1 to allow minor typos or spelling errors in search queries.
                        },
                    },
                },
            },
            {
                $lookup: {
                    from: "claims",
                    localField: "claimId",
                    foreignField: "_id",
                    as: "claimContent",
                },
            },
            {
                $lookup: {
                    from: "personalities",
                    localField: "personalities",
                    foreignField: "_id",
                    as: "personality",
                },
            },
            this.util.getVisibilityMatch(nameSpace ?? ""),
            {
                $project: {
                    title: 1,
                    contentModel: 1,
                    "personality.slug": 1,
                    "personality.name": 1,
                    slug: 1,
                    date: 1,
                },
            },
            {
                $facet: {
                    rows: [
                        {
                            $skip: skippedDocuments || 0,
                        },
                        {
                            $limit: pageSize,
                        },
                    ],
                    totalRows: [
                        {
                            $count: "totalRows",
                        },
                    ],
                },
            },
            {
                $set: {
                    totalRows: {
                        $arrayElemAt: ["$totalRows.totalRows", 0],
                    },
                },
            },
        ];

        const [result] = await this.ClaimRevisionModel.aggregate(
            aggregationPipeline
        );

        const { rows, totalRows } = result;

        return {
            totalRows,
            processedRevisions: rows,
        };
    }

    getByContentId(contentId: ClaimContentRef) {
        return this.ClaimRevisionModel.findOne({
            contentId: new Types.ObjectId(String(contentId)),
        });
    }

    private async _createContentModel(
        claim: Record<string, any>,
        claimRevisionId: Types.ObjectId
    ) {
        this.logger.debug(
            `Dispatching content model — contentModel=${claim.contentModel} revisionId=${claimRevisionId}`
        );
        switch (claim.contentModel) {
            case ContentModelEnum.Speech:
                return (
                    await this.parserService.parse(
                        parserInput(claim),
                        claimRevisionId
                    )
                )._id;
            case ContentModelEnum.Image:
                return (
                    await this.imageService.create(
                        claim.content,
                        claimRevisionId
                    )
                )._id;
            case ContentModelEnum.Debate:
                return (await this.debateService.create(claim, claimRevisionId))
                    ._id;
            case ContentModelEnum.Unattributed:
                return (
                    await this.parserService.parse(
                        parserInput(claim),
                        claimRevisionId,
                        null,
                        claim.contentModel
                    )
                )._id;
            default:
                this.logger.warn(
                    `Unknown contentModel="${claim.contentModel}" — no content document created for revisionId=${claimRevisionId}`
                );
                return undefined;
        }
    }

    private async _createSources(sources: string[] | undefined, claimId: any) {
        if (sources && Array.isArray(sources)) {
            await sources.reduce(
                (previous, source) =>
                    previous.then(() => this._createSource(source, claimId)),
                Promise.resolve()
            );
        }
    }

    private async _createSource(source: string, claimId: any) {
        try {
            const existingSources = await this.sourceService.getSourceByHref(
                source
            );
            if (existingSources) {
                void this.sourceService.updateTargetId(
                    existingSources._id,
                    claimId
                );
            } else {
                await this.sourceService.create({
                    href: source,
                    targetId: claimId,
                    targetModel: SourceTargetModel.Claim,
                });
            }
        } catch (e) {
            this.logger.error(e);
            throw e;
        }
    }
}
