import { Types } from "mongoose";
import { StatsService } from "./stats.service";
import { MongoClaimService } from "../claim/mongo/claim.service";
import { ClaimReviewService } from "../claim-review/claim-review.service";
import {
    ClaimReview,
    ClaimReviewSchema,
} from "../claim-review/schemas/claim-review.schema";
import { DebateService } from "../claim/types/debate/debate.service";
import { EventsService } from "../events/event.service";
import { SitemapService } from "../sitemap/sitemap.service";
import {
    getTestClaimModels,
    getTestTopicModel,
    stopTestMongo,
} from "../tests/mongo-contract-setup";

/**
 * Production numbers against a real MongoDB holding one claim (with its
 * sentence, published review and live debate) in each namespace.
 */
describe("production metrics leave out non-main namespaces", () => {
    const nameSpaces = ["main", "workshop-usp", "course-unb"];
    const topicId = new Types.ObjectId();
    const debateIds: Record<string, string> = {};
    let models: Awaited<ReturnType<typeof getTestClaimModels>>;
    let topicModel: Awaited<ReturnType<typeof getTestTopicModel>>;
    let reviewModel: any;
    let debateModel: any;

    const requestFor = (namespace?: string): any => ({
        params: namespace ? { namespace } : {},
        query: {},
    });

    const reviewServiceFor = (req: any) =>
        new ClaimReviewService(
            req,
            reviewModel,
            ...([{}, {}, {}, {}, {}, {}] as [any, any, any, any, any, any])
        );

    const claimServiceFor = (req: any) =>
        new MongoClaimService(
            req,
            models.claim as any,
            ...([{}, {}, {}, {}, {}, {}, {}] as [
                any,
                any,
                any,
                any,
                any,
                any,
                any
            ])
        );

    beforeAll(async () => {
        models = await getTestClaimModels();
        topicModel = await getTestTopicModel();
        const { db } = models.claim;
        reviewModel = db.model(ClaimReview.name, ClaimReviewSchema);
        debateModel = db.model("Debate");

        await topicModel.create({
            _id: topicId,
            name: "Saúde",
            slug: "saude",
            language: "pt",
        });

        for (const nameSpace of nameSpaces) {
            const claimId = new Types.ObjectId();
            const revisionId = new Types.ObjectId();
            const data_hash = `hash-${nameSpace}`;
            const debate = await debateModel.create({
                data_hash,
                isLive: true,
                claimRevisionId: revisionId,
            });
            debateIds[nameSpace] = String(debate._id);
            await models.claimRevision.create({
                _id: revisionId,
                claimId,
                title: nameSpace,
                slug: nameSpace,
                contentModel: "Debate",
                contentId: debate._id,
                date: new Date(),
                personalities: [],
            } as any);
            await models.claim.create({
                _id: claimId,
                slug: nameSpace,
                nameSpace,
                latestRevision: revisionId,
                personalities: [],
            } as any);
            await models.sentence.create({
                data_hash,
                props: {},
                content: nameSpace,
                claimRevisionId: revisionId,
                topics: [{ id: topicId, label: "Saúde", value: "Q1" }],
            } as any);
            await reviewModel.create({
                target: claimId,
                targetModel: "Claim",
                usersId: [],
                data_hash,
                report: new Types.ObjectId(),
                reportModel: "Fact-checking",
                date: new Date(),
                isPublished: true,
                nameSpace,
            });
        }
    }, 60_000);

    afterAll(stopTestMongo);

    it("home stats count the main claim and review only", async () => {
        const req = requestFor();
        const stats = await new StatsService(
            req,
            reviewServiceFor(req),
            { count: async () => 0 } as any,
            claimServiceFor(req)
        ).getHomeStats();

        expect(await models.claim.countDocuments({})).toBe(3);
        expect(stats).toMatchObject({ claims: 1, reviews: 1 });
    });

    it.each(["main", "course-unb"])(
        "home of %s lists only its live debates",
        async (nameSpace) => {
            const service = new DebateService(
                debateModel,
                ...([{}, {}, {}, {}, {}, {}] as [any, any, any, any, any, any])
            );

            const debates = await service.listLiveByNameSpace(nameSpace, 6);

            expect(debates.map(({ _id }) => String(_id))).toEqual([
                debateIds[nameSpace],
            ]);
        }
    );

    it("event metrics count the claims and reviews of main only", async () => {
        const events = [{ data_hash: "event", mainTopic: { _id: topicId } }];
        const query: any = { exec: async () => events };
        for (const step of ["skip", "limit", "sort", "lean", "populate"]) {
            query[step] = () => query;
        }
        const req = requestFor();
        const service = new EventsService(
            req,
            {
                find: () => query,
                countDocuments: () => ({ exec: async () => 1 }),
            } as any,
            topicModel as any,
            reviewServiceFor(req),
            {} as any,
            {} as any
        );

        const { eventMetrics } = await service.findAll({
            page: 0,
            pageSize: 6,
        } as any);

        expect(eventMetrics.event).toMatchObject({ claims: 1, reviews: 1 });
    });

    it("the sitemap asks for main claims only", async () => {
        const claimService = { listAll: vi.fn(async () => ({ data: [] })) };
        await new SitemapService(
            { listAll: async () => [{ _id: "p1", slug: "p-1" }] } as any,
            claimService as any,
            {} as any
        ).getSitemap("https://example.org");

        expect(claimService.listAll).toHaveBeenCalledWith(
            0,
            0,
            "asc",
            expect.objectContaining({ nameSpace: "main" })
        );
    });
});
