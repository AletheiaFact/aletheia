import request from "supertest";
import { Test, TestingModule } from "@nestjs/testing";
import { ValidationPipe } from "@nestjs/common";
import { MongoClient, ObjectId } from "mongodb";
import { AppModule } from "../app.module";
import { SessionOrM2MGuard } from "../auth/m2m-or-session.guard";
import { Roles } from "../auth/ability/ability.factory";
import { AdminUserMock } from "./utils/AdminUserMock";
import { TestConfigOptions } from "./utils/TestConfigOptions";
import { CleanupDatabase } from "./utils/CleanupDatabase";
import { getTestDbName } from "./utils/getTestDbName";
import { buildImpactReport } from "../../lib/review-task-metrics";
import {
    completeFlowRows,
    oid,
    task,
    USERS,
} from "../../lib/review-task-metrics/fixtures/history-shapes";

const ROUTE = "/api/stats/review-task-metrics";
// After the whole synthetic flow (March 2024), before any real clock.
const PAST_CUT_OFF = "2024-06-01T00:00:00Z";
const LONG_REPORT = `<p>${"report text ".repeat(200)}</p>`;

/**
 * GET api/stats/review-task-metrics against a real MongoDB: the rows are
 * stored as the application stores them (ObjectId, Date, the whole review
 * form copied into every history row), so the projections, the hooks the
 * reads must not trigger and the module wiring are all exercised.
 */
describe("Review task metrics (e2e)", () => {
    let app: any;
    let client: MongoClient;
    let seededAt: number;
    const template = task();
    const taskId = new ObjectId(String(template._id));
    const targetId = new ObjectId(String(template.target));
    const dataHash = String(template.data_hash);
    const reviewForm = {
        usersId: [new ObjectId(USERS.checker)],
        summary: "A summary",
        report: LONG_REPORT,
        classification: "false",
        visualEditor: { type: "doc", content: [{ type: "paragraph" }] },
        sources: [{ href: "https://example.org" }],
    };

    const reviewTasks = [
        {
            ...template,
            _id: taskId,
            target: targetId,
            createdAt: new Date("2024-03-01T10:00:00Z"),
            updatedAt: new Date("2024-03-05T14:00:00Z"),
            machine: {
                value: "published",
                context: {
                    reviewData: reviewForm,
                    review: { personality: null },
                },
            },
        },
    ];
    const histories = [
        ...completeFlowRows().map((history, index) => {
            const details = history.details!;
            const user = (history.user as { $oid: string }).$oid;
            return {
                _id: new ObjectId(String(history._id)),
                targetId: taskId,
                // Rows written before June 2024 carry the old model name.
                targetModel: index === 0 ? "ClaimReviewTask" : "ReviewTask",
                type: history.type,
                user: new ObjectId(user),
                date: new Date(String(history.date)),
                details: {
                    after: { ...reviewForm, ...(details.after as object) },
                    before: details.before && {
                        ...reviewForm,
                        ...(details.before as object),
                    },
                },
            };
        }),
        // Another target model: not a review-task row, must not be read.
        {
            _id: new ObjectId(oid("2024-03-06T10:00:00Z", 0x77)),
            targetId,
            targetModel: "Claim",
            type: "update",
            user: new ObjectId(USERS.admin),
            date: new Date("2024-03-06T10:00:00Z"),
            details: { after: { slug: "a" }, before: { slug: "b" } },
        },
    ];
    const claimReview = (at: string, n: number, isDeleted: boolean) => ({
        _id: new ObjectId(oid(at, n)),
        data_hash: dataHash,
        target: targetId,
        targetModel: "Claim",
        usersId: [new ObjectId(USERS.checker)],
        report: new ObjectId(),
        reportModel: "Fact-checking",
        nameSpace: "main",
        date: new Date(at),
        createdAt: new Date(at),
        isPublished: true,
        isHidden: false,
        isPartialReview: false,
        isDeleted,
    });
    const claimReviews = [
        claimReview("2024-03-05T14:00:01Z", 0x91, false),
        // Published again by mistake and removed: soft-deleted rows count.
        claimReview("2024-03-06T09:00:00Z", 0x92, true),
    ];
    const claim = (_id: ObjectId, at: string, isDeleted: boolean) => ({
        _id,
        slug: `claim-${_id.toHexString()}`,
        personalities: [],
        latestRevision: new ObjectId(),
        nameSpace: "main",
        createdAt: new Date(at),
        isHidden: false,
        isDeleted,
    });
    const claims = [
        claim(targetId, "2024-02-28T09:00:00Z", false),
        claim(
            new ObjectId(oid("2024-02-20T09:00:00Z", 0x33)),
            "2024-02-20T09:00:00Z",
            true
        ),
    ];

    const db = () => client.db(getTestDbName(process.env.MONGO_URI!));
    const metric = (
        metrics: Array<{ id: string; value: number | null }>,
        id: string
    ) => metrics.find((item) => item.id === id)?.value;

    beforeAll(async () => {
        const mongoUri = process.env.MONGO_URI!;
        await CleanupDatabase(mongoUri);
        client = await MongoClient.connect(mongoUri);
        await db().collection("reviewtasks").insertMany(reviewTasks);
        await db().collection("histories").insertMany(histories);
        await db().collection("claimreviews").insertMany(claimReviews);
        await db().collection("claims").insertMany(claims);
        seededAt = Date.now();

        const moduleFixture: TestingModule = await Test.createTestingModule({
            imports: [
                AppModule.register({
                    ...TestConfigOptions.config,
                    db: {
                        ...TestConfigOptions.config.db,
                        connection_uri: mongoUri,
                    },
                }),
            ],
        }).compile();

        app = moduleFixture.createNestApplication();
        // Stands in for the session, which the global guard requires. Only the
        // look-up is replaced, so the route's own admin check is the real one.
        SessionOrM2MGuard.prototype.canActivate = async (context) => {
            const req = context.switchToHttp().getRequest();
            req.user = {
                _id: AdminUserMock._id,
                role: { main: req.headers["x-test-role"] ?? Roles.Admin },
            };
            return true;
        };
        app.useGlobalPipes(
            new ValidationPipe({
                transform: true,
                transformOptions: { enableImplicitConversion: true },
                whitelist: true,
                forbidNonWhitelisted: true,
            })
        );
        await app.init();
    });

    afterAll(async () => {
        await app.close();
        await client.close();
        await CleanupDatabase(process.env.MONGO_URI!);
    });

    it("returns the aggregates of what is stored, and nothing else", async () => {
        const res = await request(app.getHttpServer()).get(ROUTE).expect(200);

        expect(Object.keys(res.body).sort()).toEqual([
            "asOf",
            "cohorts",
            "counts",
            "metrics",
            "reconciliation",
            "scopes",
        ]);
        // No cut-off asked for: it is the moment the rows were read.
        expect(Date.parse(res.body.asOf)).toBeGreaterThanOrEqual(seededAt);
        expect(Date.parse(res.body.asOf)).toBeLessThanOrEqual(Date.now());
        expect(res.body.counts).toMatchObject({
            reviewTasks: 1,
            // Both target model names, and only those.
            reviewTaskHistoryRows: 7,
            otherHistoryRows: 0,
            orphanHistoryRows: 0,
            // The soft-deleted review and claim are read too.
            claimReviews: 2,
            claimReviewsWithoutTask: 0,
            claims: 2,
            tasksSkipped: {},
        });
        expect(metric(res.body.metrics, "tasks.withHistory.core")).toBe(1);
        expect(metric(res.body.metrics, "tasks.withPublicReview.core")).toBe(1);

        for (const userId of Object.values(USERS)) {
            expect(res.text).not.toContain(userId);
        }
        expect(res.text).not.toContain(taskId.toHexString());
        expect(res.text).not.toContain(dataHash);
        expect(res.text).not.toMatch(/"u\d+"/);
        expect(res.text).not.toContain("report text");
    });

    it("gives the figures the offline report gives for the same rows", async () => {
        const offline = buildImpactReport(
            { reviewTasks, histories, claimReviews, claims },
            { asOfMs: Date.parse(PAST_CUT_OFF), snapshotAtMs: Date.now() }
        );
        const expected = JSON.parse(JSON.stringify(offline));

        const res = await request(app.getHttpServer())
            .get(ROUTE)
            .query({ asOf: PAST_CUT_OFF })
            .expect(200);

        expect(res.body.asOf).toBe("2024-06-01T00:00:00.000Z");
        expect(res.body.metrics).toEqual(expected.metrics);
        expect(res.body.scopes).toEqual(expected.scopes);
        expect(res.body.cohorts).toEqual(expected.cohorts);
        expect(res.body.reconciliation).toEqual(expected.reconciliation);
        // The fixture's own figure: submitted 2 March 20:00, public review
        // 5 March 14:00.
        expect(
            metric(
                res.body.metrics,
                "stage.approvalToPublication.medianHours.core"
            )
        ).toBe(66);
    });

    it("is closed to a user who is not an admin", async () => {
        await request(app.getHttpServer())
            .get(ROUTE)
            .set("x-test-role", Roles.FactChecker)
            .expect(401);
    });

    it("answers 400 to a cut-off that is not a date-time", async () => {
        const res = await request(app.getHttpServer())
            .get(ROUTE)
            .query({ asOf: "last week" })
            .expect(400);

        expect(JSON.stringify(res.body)).toContain("Validation failed");
    });

    it("does not read the database again within the TTL", async () => {
        await db()
            .collection("reviewtasks")
            .insertOne({
                ...reviewTasks[0],
                _id: new ObjectId(),
                data_hash: "f".repeat(32),
            });

        const res = await request(app.getHttpServer()).get(ROUTE).expect(200);

        expect(res.body.counts.reviewTasks).toBe(1);
    });
});
