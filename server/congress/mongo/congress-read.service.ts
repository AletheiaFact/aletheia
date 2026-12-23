import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { FilterQuery, Model, PipelineStage, Types } from "mongoose";
import { NameSpaceEnum } from "../../auth/name-space/schemas/name-space.schema";
import {
    ClaimReview,
    ClaimReviewDocument,
} from "../../claim-review/schemas/claim-review.schema";
import type {
    CongressStats,
    ICongressReadService,
    MembersQuery,
    PublicCheck,
    PublicMember,
} from "../../interfaces/congress.service.interface";
import { ReportModelEnum, ReviewTaskTypeEnum } from "../../types/enums";
import { accentInsensitiveRegex } from "../../util/regex.util";
import { partyBalance } from "../shared/congress.rules";
import {
    CongressMember,
    CongressMemberDocument,
} from "./schemas/congress-member.schema";
import {
    CongressSpeech,
    CongressSpeechDocument,
} from "./schemas/congress-speech.schema";

const DAY_MS = 24 * 60 * 60 * 1000;

const VISIBLE = { isHidden: { $ne: true }, isDeleted: { $ne: true } };

interface MemberKey {
    house: string;
    externalId: string;
}
const keyOf = (house: string, externalId: string) => `${house}:${externalId}`;

type SpeechSummary = Pick<
    CongressSpeech,
    | "house"
    | "memberExternalId"
    | "startedAt"
    | "sourceUrl"
    | "party"
    | "state"
    | "claimId"
>;

@Injectable()
export class MongoCongressReadService implements ICongressReadService {
    constructor(
        @InjectModel(CongressMember.name)
        private readonly memberModel: Model<CongressMemberDocument>,
        @InjectModel(CongressSpeech.name)
        private readonly speechModel: Model<CongressSpeechDocument>,
        @InjectModel(ClaimReview.name)
        private readonly claimReviewModel: Model<ClaimReviewDocument>
    ) {}

    async listMembers(query: MembersQuery) {
        const { page, pageSize, house, party, state, inOffice, q } = query;
        const text = q && { $regex: accentInsensitiveRegex(q), $options: "i" };
        const filter: FilterQuery<CongressMemberDocument> = {
            ...(house && { house }),
            ...(party && { party }),
            ...(state && { state }),
            ...(inOffice !== undefined && { inOffice }),
            ...(text && { $or: [{ name: text }, { fullName: text }] }),
        };
        const [members, total, parties, states] = await Promise.all([
            this.memberModel
                .find(filter)
                .collation({ locale: "pt" })
                .sort({ name: 1, _id: 1 })
                .skip(page * pageSize)
                .limit(pageSize)
                .populate(this.visiblePersonality())
                .lean(),
            this.memberModel.countDocuments(filter),
            this.memberModel.distinct("party"),
            this.memberModel.distinct("state"),
        ]);
        const byLocale = (a: string, b: string) => a.localeCompare(b, "pt");
        return {
            data: await this.withCounts(members),
            total,
            totalPages: Math.ceil(total / pageSize),
            parties: (parties as string[]).sort(byLocale),
            states: (states as string[]).sort(byLocale),
        };
    }

    async getByPersonality(
        personalityId: string,
        page: number,
        pageSize: number
    ) {
        // One person can have been a member of both houses: one entry each.
        const memberships: any[] = await this.memberModel
            .find({ personality: personalityId } as any)
            .sort({ inOffice: -1, updatedAt: -1 })
            .populate(this.visiblePersonality())
            .lean();
        const none = {
            member: null,
            checks: { data: [], total: 0, totalPages: 0 },
        };
        if (!memberships[0]?.personality) return none;

        const speeches = await this.findSpeeches(memberships);
        const byClaim = new Map(
            speeches
                .filter((speech) => speech.claimId)
                .map((speech) => [String(speech.claimId), speech])
        );
        const reviews = await this.findPublishedReviews([...byClaim.keys()]);
        const startOf = (review: { target: unknown }) =>
            byClaim.get(String(review.target))!.startedAt.getTime();
        reviews.sort(
            (a, b) =>
                startOf(b) - startOf(a) ||
                b.date.getTime() - a.date.getTime() ||
                a.data_hash.localeCompare(b.data_hash)
        );

        const { slug } = memberships[0].personality;
        const data = reviews
            .slice(page * pageSize, (page + 1) * pageSize)
            .map((review): PublicCheck => {
                const speech = byClaim.get(String(review.target))!;
                return {
                    data_hash: review.data_hash,
                    sentence: review.sentence,
                    classification: review.classification,
                    ...(review.methodology && {
                        methodology: review.methodology,
                    }),
                    date: speech.startedAt.toISOString(),
                    reviewedAt: review.date.toISOString(),
                    reportHref: `/personality/${slug}/claim/${review.claimSlug}/sentence/${review.data_hash}`,
                    speechUrl: speech.sourceUrl,
                    party: speech.party,
                    state: speech.state,
                };
            });
        return {
            member: this.toPublicMember(memberships[0], {
                speechCount: speeches.length,
                checkedCount: reviews.length,
            }),
            checks: {
                data,
                total: reviews.length,
                totalPages: Math.ceil(reviews.length / pageSize),
            },
        };
    }

    async getStats({
        from,
        to,
    }: {
        from?: Date;
        to?: Date;
    }): Promise<CongressStats> {
        const count = (condition: object) => ({
            $sum: { $cond: [condition, 1, 0] },
        });
        const isKnown = (field: string) => ({
            $ne: [{ $ifNull: [field, null] }, null],
        });
        const parties = await this.speechModel.aggregate([
            {
                $match: {
                    ...((from || to) && {
                        startedAt: {
                            ...(from && { $gte: from }),
                            ...(to && { $lte: to }),
                        },
                    }),
                },
            },
            {
                $group: {
                    _id: "$party",
                    speeches: { $sum: 1 },
                    processed: count(isKnown("$processedAt")),
                    withPublishedAt: count(isKnown("$publishedAt")),
                    processedWithin24h: count({
                        $and: [
                            isKnown("$publishedAt"),
                            {
                                $lte: [
                                    {
                                        $subtract: [
                                            "$processedAt",
                                            "$publishedAt",
                                        ],
                                    },
                                    DAY_MS,
                                ],
                            },
                        ],
                    }),
                    checkable: { $sum: "$checkableCount" },
                    selected: { $sum: { $size: "$filedSentences" } },
                },
            },
        ]);
        const sum = (key: string) =>
            parties.reduce((total, party) => total + party[key], 0);
        return {
            from: from?.toISOString() ?? null,
            to: to?.toISOString() ?? null,
            speeches: sum("speeches"),
            processed: sum("processed"),
            processedWithin24h: sum("processedWithin24h"),
            withPublishedAt: sum("withPublishedAt"),
            checkable: sum("checkable"),
            filed: sum("selected"),
            rows: partyBalance(
                parties.map(({ _id, ...party }) => ({ ...party, party: _id }))
            ),
        };
    }

    private visiblePersonality() {
        return {
            path: "personality",
            select: "name slug",
            match: VISIBLE,
        };
    }

    private async withCounts(members: any[]): Promise<PublicMember[]> {
        const speeches = await this.findSpeeches(members);
        const claimIds = speeches.flatMap((speech) =>
            speech.claimId ? [String(speech.claimId)] : []
        );
        const checksByClaim = new Map<string, number>();
        for (const { target } of await this.findPublishedReviews(claimIds)) {
            const id = String(target);
            checksByClaim.set(id, (checksByClaim.get(id) ?? 0) + 1);
        }
        const counts = new Map<
            string,
            { speechCount: number; checkedCount: number }
        >();
        for (const speech of speeches) {
            const key = keyOf(speech.house, speech.memberExternalId);
            const entry = counts.get(key) ?? {
                speechCount: 0,
                checkedCount: 0,
            };
            entry.speechCount++;
            entry.checkedCount +=
                checksByClaim.get(String(speech.claimId)) ?? 0;
            counts.set(key, entry);
        }
        return members.map((member) =>
            this.toPublicMember(
                member,
                counts.get(keyOf(member.house, member.externalId)) ?? {
                    speechCount: 0,
                    checkedCount: 0,
                }
            )
        );
    }

    private toPublicMember(
        member: any,
        counts: { speechCount: number; checkedCount: number }
    ): PublicMember {
        const { personality } = member;
        return {
            _id: String(member._id),
            house: member.house,
            externalId: member.externalId,
            name: member.name,
            party: member.party,
            state: member.state,
            inOffice: member.inOffice,
            ...(member.wikidataId && { wikidataId: member.wikidataId }),
            ...(member.profileUrl && { profileUrl: member.profileUrl }),
            ...(personality && {
                personality: {
                    _id: String(personality._id),
                    slug: personality.slug,
                    name: personality.name,
                },
            }),
            ...counts,
        };
    }

    private async findSpeeches(members: MemberKey[]): Promise<SpeechSummary[]> {
        if (!members.length) return [];
        return this.speechModel
            .find({
                $or: members.map(({ house, externalId }) => ({
                    house,
                    memberExternalId: externalId,
                })),
            } as any)
            .select(
                "house memberExternalId startedAt sourceUrl party state claimId"
            )
            .lean();
    }

    /** Published, visible reviews of visible claims, with label and sentence. */
    private async findPublishedReviews(claimIds: string[]): Promise<
        {
            target: Types.ObjectId;
            data_hash: string;
            date: Date;
            claimSlug: string;
            sentence: string;
            classification: PublicCheck["classification"];
            methodology?: string;
        }[]
    > {
        if (!claimIds.length) return [];
        const joinOne = (
            from: string,
            localField: string,
            foreignField: string,
            as: string,
            project: Record<string, 1>,
            match: Record<string, unknown> = {}
        ): PipelineStage[] => [
            {
                $lookup: {
                    from,
                    localField,
                    foreignField,
                    pipeline: [
                        { $match: match },
                        { $limit: 1 },
                        { $project: project },
                    ],
                    as,
                },
            },
            { $unwind: `$${as}` },
        ];
        return this.claimReviewModel.aggregate([
            {
                $match: {
                    target: {
                        $in: claimIds.map((id) => new Types.ObjectId(id)),
                    },
                    targetModel: ReviewTaskTypeEnum.Claim,
                    reportModel: ReportModelEnum.FactChecking,
                    nameSpace: NameSpaceEnum.Main,
                    isPublished: true,
                    ...VISIBLE,
                },
            },
            ...joinOne(
                "claims",
                "target",
                "_id",
                "claim",
                { slug: 1 },
                VISIBLE
            ),
            ...joinOne("reports", "report", "_id", "report", {
                classification: 1,
                classificationMethodology: 1,
            }),
            ...joinOne(
                "sentences",
                "data_hash",
                "data_hash",
                "sentence",
                { content: 1 },
                { isDraft: { $ne: true } }
            ),
            {
                $project: {
                    _id: 0,
                    target: 1,
                    data_hash: 1,
                    date: 1,
                    claimSlug: "$claim.slug",
                    sentence: "$sentence.content",
                    classification: "$report.classification",
                    methodology: "$report.classificationMethodology",
                },
            },
        ]);
    }
}
