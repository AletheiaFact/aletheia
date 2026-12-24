import { Test } from "@nestjs/testing";
import { getModelToken } from "@nestjs/mongoose";
import {
    buildImpactReport,
    ImpactReportInput,
} from "../../lib/review-task-metrics";
import {
    completeFlowRows,
    oid,
    row,
    task,
    USERS,
} from "../../lib/review-task-metrics/fixtures/history-shapes";
import { ClaimReview } from "../claim-review/mongo/schemas/claim-review.schema";
import { Claim } from "../claim/mongo/schemas/claim.schema";
import { History } from "../history/mongo/schemas/history.schema";
import { ReviewTask } from "../review-task/mongo/schemas/review-task.schema";
import {
    REVIEW_TASK_METRICS_MAX_REPORTS,
    REVIEW_TASK_METRICS_TTL_MS,
    ReviewTaskMetricsReport,
    ReviewTaskMetricsService,
} from "./shared/review-task-metrics.service";
import { MongoReviewTaskMetricsService } from "./mongo/review-task-metrics.service";

// SYNTHETIC rows (lib/review-task-metrics/fixtures): no figure here comes
// from production or from an issue.
const NOW = Date.parse("2026-12-01T00:00:00Z");
const PUBLISHED_HASH = "0123456789abcdef0123456789abcdef";
const EMPTY_TASK_ID = oid("2026-11-02T10:00:00Z", 11);
const DRAFTED_TASK_ID = oid("2026-11-03T10:00:00Z", 12);
const UNDRAFT = { assigned: "undraft" };

/** Three tasks: one published in `main`, two open in other namespaces. */
const rows = (): Required<ImpactReportInput> => ({
    reviewTasks: [
        task({
            machine: {
                value: "published",
                context: {
                    reviewData: {
                        usersId: [USERS.checker],
                        summary: "A summary",
                        report: "<p>The whole report</p>",
                        classification: "false",
                        visualEditor: { type: "doc", content: [{}] },
                    },
                },
            },
        }),
        // Taken and left: the review form holds nothing.
        task({
            _id: EMPTY_TASK_ID,
            data_hash: "1".repeat(32),
            nameSpace: "oficina-2026",
            target: oid("2026-11-02T09:00:00Z", 21),
            createdAt: "2026-11-02T10:00:00.000Z",
            updatedAt: "2026-11-02T10:00:00.000Z",
            machine: {
                value: UNDRAFT,
                context: {
                    reviewData: {
                        usersId: [USERS.secondChecker],
                        summary: "",
                        report: "",
                        classification: "",
                        visualEditor: null,
                    },
                },
            },
        }),
        // Only the editor document was saved.
        task({
            _id: DRAFTED_TASK_ID,
            data_hash: "2".repeat(32),
            nameSpace: "partner-hub",
            target: oid("2026-11-03T09:00:00Z", 22),
            createdAt: "2026-11-03T10:00:00.000Z",
            updatedAt: "2026-11-03T10:00:00.000Z",
            machine: {
                value: UNDRAFT,
                context: {
                    reviewData: {
                        usersId: [USERS.secondChecker],
                        visualEditor: { type: "doc", content: [] },
                    },
                },
            },
        }),
    ],
    histories: [
        ...completeFlowRows(),
        row({
            at: "2026-11-02T10:00:00Z",
            type: "assigned",
            before: null,
            after: UNDRAFT,
            user: USERS.secondChecker,
            targetId: EMPTY_TASK_ID,
        }),
        row({
            at: "2026-11-03T10:00:00Z",
            type: "assigned",
            before: null,
            after: UNDRAFT,
            user: USERS.secondChecker,
            targetId: DRAFTED_TASK_ID,
        }),
    ],
    claimReviews: [
        {
            _id: oid("2024-03-05T14:00:01Z", 0x99),
            data_hash: PUBLISHED_HASH,
            date: "2024-03-05T14:00:01Z",
            createdAt: "2024-03-05T14:00:01Z",
            isPublished: true,
            isHidden: false,
            isDeleted: false,
        },
    ],
    claims: [
        {
            _id: task().target,
            nameSpace: "main",
            createdAt: "2024-02-28T09:00:00Z",
        },
    ],
});

const metric = (report: ReviewTaskMetricsReport, id: string) => {
    const found = report.metrics.find((item) => item.id === id);
    if (!found) {
        throw new Error(`no metric ${id}`);
    }
    return found;
};

describe("ReviewTaskMetricsService", () => {
    let service: ReviewTaskMetricsService;
    let models: Record<
        "reviewTask" | "history" | "claimReview" | "claim",
        { aggregate: ReturnType<typeof vi.fn> }
    >;

    beforeEach(async () => {
        vi.useFakeTimers({ toFake: ["Date"], now: NOW });
        const data = rows();
        models = {
            reviewTask: {
                aggregate: vi.fn().mockResolvedValue(data.reviewTasks),
            },
            history: { aggregate: vi.fn().mockResolvedValue(data.histories) },
            claimReview: {
                aggregate: vi.fn().mockResolvedValue(data.claimReviews),
            },
            claim: { aggregate: vi.fn().mockResolvedValue(data.claims) },
        };
        const testingModule = await Test.createTestingModule({
            providers: [
                MongoReviewTaskMetricsService,
                {
                    provide: getModelToken(ReviewTask.name),
                    useValue: models.reviewTask,
                },
                {
                    provide: getModelToken(History.name),
                    useValue: models.history,
                },
                {
                    provide: getModelToken(ClaimReview.name),
                    useValue: models.claimReview,
                },
                { provide: getModelToken(Claim.name), useValue: models.claim },
            ],
        }).compile();
        service = testingModule.get(MongoReviewTaskMetricsService);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    const reads = () =>
        Object.values(models).map((model) => model.aggregate.mock.calls.length);

    describe("report", () => {
        it("returns the library's aggregates for the rows read", async () => {
            const report = await service.getMetrics();

            expect(report.asOf).toBe("2026-12-01T00:00:00.000Z");
            expect(report.counts).toMatchObject({
                reviewTasks: 3,
                reviewTaskHistoryRows: 9,
                orphanHistoryRows: 0,
                claimReviews: 1,
                claims: 1,
                tasksSkipped: {},
            });
            expect(metric(report, "tasks.total.all").value).toBe(3);
            expect(metric(report, "tasks.total.core").value).toBe(1);
            expect(metric(report, "tasks.total.ns.partner-hub").value).toBe(1);
            expect(report.scopes.map((scope) => scope.id)).toEqual(
                expect.arrayContaining([
                    "all",
                    "core",
                    "ns.main",
                    "ns.oficina-2026",
                    "ns.partner-hub",
                ])
            );
            expect(report.cohorts.map((cohort) => cohort.id)).toContain(
                "y2026"
            );
            expect(report.reconciliation.length).toBeGreaterThan(0);
        });

        it("matches the offline report computed from the same rows", async () => {
            const offline = buildImpactReport(rows(), {
                asOfMs: NOW,
                snapshotAtMs: NOW,
            });

            const report = await service.getMetrics();

            expect(report.metrics).toEqual(offline.metrics);
            expect(report.scopes).toEqual(offline.scopes);
            expect(report.cohorts).toEqual(offline.cohorts);
            expect(report.reconciliation).toEqual(offline.reconciliation);
            expect(report.counts).toEqual(offline.counts);
            // Dropping the review text must not change what "empty form" means.
            expect(metric(report, "backlog.withoutContent.all")).toMatchObject({
                value: 1,
                n: 2,
            });
        });

        it("uses the cut-off and the publication policy asked for", async () => {
            const asOf = Date.parse("2024-03-02T00:00:00Z");
            const offline = buildImpactReport(rows(), {
                asOfMs: asOf,
                snapshotAtMs: NOW,
                publishedAtPolicy: "latest",
            });

            const report = await service.getMetrics({
                asOf,
                publishedAtPolicy: "latest",
            });

            expect(report.asOf).toBe("2024-03-02T00:00:00.000Z");
            expect(report.metrics).toEqual(offline.metrics);
            // The two tasks of November 2026 did not exist yet.
            expect(metric(report, "tasks.total.all").value).toBe(1);
        });

        it("never counts past the moment the rows were read", async () => {
            const report = await service.getMetrics({
                asOf: Date.parse("2030-01-01T00:00:00Z"),
            });

            expect(report.asOf).toBe("2026-12-01T00:00:00.000Z");
            expect(report).toBe(await service.getMetrics());
        });
    });

    describe("aggregates only", () => {
        it("returns no per-task record", async () => {
            const report = await service.getMetrics();

            expect(Object.keys(report).sort()).toEqual([
                "asOf",
                "cohorts",
                "counts",
                "metrics",
                "reconciliation",
                "scopes",
            ]);
            expect(report).not.toHaveProperty("records");
        });

        it("returns no user id, pseudonymous token, task id or data hash", async () => {
            const report = await service.getMetrics();
            const body = JSON.stringify(report);

            for (const userId of Object.values(USERS)) {
                expect(body).not.toContain(userId);
            }
            // Tokens of createSequentialPseudonymizer: "u1", "u2", …
            expect(body).not.toMatch(/"u\d+"/);
            for (const { _id, data_hash, target } of rows().reviewTasks) {
                expect(body).not.toContain(String(_id));
                expect(body).not.toContain(String(data_hash));
                expect(body).not.toContain(String(target));
            }
            const keys = new Set<string>();
            JSON.parse(body, (key, value) => {
                keys.add(key);
                return value;
            });
            for (const key of [
                "actorTokens",
                "assigneeTokens",
                "usersId",
                "user",
                "taskId",
                "dataHash",
                "name",
                "email",
            ]) {
                expect(keys).not.toContain(key);
            }
        });
    });

    describe("reads", () => {
        it("asks only for review-task history rows, under both target model names", async () => {
            await service.getMetrics();

            const [[pipeline]] = models.history.aggregate.mock.calls;
            expect(pipeline[0]).toEqual({
                $match: {
                    targetModel: { $in: ["ReviewTask", "ClaimReviewTask"] },
                },
            });
        });

        it("projects every collection to the fields the library reads", async () => {
            await service.getMetrics();

            const projection = (model: typeof models["claim"]) => {
                const [[pipeline]] = model.aggregate.mock.calls;
                const stage = pipeline[pipeline.length - 1];
                expect(Object.keys(stage)).toEqual(["$project"]);
                return Object.keys(stage.$project).sort();
            };
            // `details.after` is a copy of the whole review form: only the
            // state and the people on it are read.
            expect(projection(models.history)).toEqual([
                "createdAt",
                "date",
                "details.after.crossCheckerId",
                "details.after.reviewerId",
                "details.after.usersId",
                "details.after.value",
                "details.before.usersId",
                "details.before.value",
                "targetId",
                "targetModel",
                "type",
                "user",
            ]);
            expect(projection(models.reviewTask)).toEqual([
                "createdAt",
                "data_hash",
                "machine.context.reviewData.classification",
                "machine.context.reviewData.crossCheckerId",
                "machine.context.reviewData.report",
                "machine.context.reviewData.reviewerId",
                "machine.context.reviewData.summary",
                "machine.context.reviewData.usersId",
                "machine.context.reviewData.visualEditor",
                "machine.value",
                "nameSpace",
                "reportModel",
                "reviewTaskType",
                "target",
                "updatedAt",
            ]);
            expect(projection(models.claimReview)).toEqual([
                "createdAt",
                "data_hash",
                "date",
                "isDeleted",
                "isHidden",
                "isPublished",
            ]);
            expect(projection(models.claim)).toEqual([
                "createdAt",
                "isDeleted",
                "isHidden",
                "nameSpace",
            ]);
        });
    });

    describe("cache", () => {
        it("answers a repeated query without reading the database again", async () => {
            const first = await service.getMetrics();
            vi.setSystemTime(NOW + REVIEW_TASK_METRICS_TTL_MS - 1);
            const second = await service.getMetrics();

            expect(second).toBe(first);
            expect(reads()).toEqual([1, 1, 1, 1]);
        });

        it("answers another cut-off from the rows already read", async () => {
            const now = await service.getMetrics();
            const earlier = await service.getMetrics({
                asOf: Date.parse("2024-03-02T00:00:00Z"),
            });

            expect(earlier.asOf).not.toBe(now.asOf);
            expect(reads()).toEqual([1, 1, 1, 1]);
        });

        it("reads again once the rows are older than the TTL", async () => {
            const first = await service.getMetrics();
            vi.setSystemTime(NOW + REVIEW_TASK_METRICS_TTL_MS);
            const second = await service.getMetrics();

            expect(reads()).toEqual([2, 2, 2, 2]);
            expect(second).not.toBe(first);
            expect(second.asOf).toBe(
                new Date(NOW + REVIEW_TASK_METRICS_TTL_MS).toISOString()
            );
        });

        it("shares one read between requests that arrive together", async () => {
            const [first, second] = await Promise.all([
                service.getMetrics(),
                service.getMetrics(),
            ]);

            expect(second).toBe(first);
            expect(reads()).toEqual([1, 1, 1, 1]);
        });

        it("does not keep a failed read", async () => {
            models.history.aggregate.mockRejectedValueOnce(
                new Error("connection lost")
            );

            await expect(service.getMetrics()).rejects.toThrow(
                "connection lost"
            );
            await expect(service.getMetrics()).resolves.toMatchObject({
                asOf: "2026-12-01T00:00:00.000Z",
            });
            expect(models.history.aggregate).toHaveBeenCalledTimes(2);
        });

        it("keeps a bounded number of reports per read", async () => {
            const day = 24 * 60 * 60 * 1000;
            const first = await service.getMetrics({ asOf: NOW - day });
            for (
                let days = 2;
                days <= REVIEW_TASK_METRICS_MAX_REPORTS + 1;
                days++
            ) {
                await service.getMetrics({ asOf: NOW - days * day });
            }

            // The oldest report was dropped and is computed again, still
            // without touching the database.
            const again = await service.getMetrics({ asOf: NOW - day });
            expect(again).toEqual(first);
            expect(again).not.toBe(first);
            expect(reads()).toEqual([1, 1, 1, 1]);
        });
    });
});
