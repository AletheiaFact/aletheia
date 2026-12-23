import { completeFlowRows, oid, row, task } from "./fixtures/history-shapes";
import { buildImpactReport, ImpactReportInput } from "./report";

const asOfMs = Date.parse("2026-12-01T00:00:00Z");
const HASH = "0123456789abcdef0123456789abcdef";

const publicReview = (at: string, dataHash = HASH) => ({
    _id: oid(at, 0x99),
    data_hash: dataHash,
    date: at,
    createdAt: at,
    isPublished: true,
    isHidden: false,
    isDeleted: false,
});

/** One fact-check that went through the whole flow in March 2024. */
const oneCheck = (): ImpactReportInput => ({
    reviewTasks: [task()],
    histories: completeFlowRows(),
    claimReviews: [publicReview("2024-03-05T14:00:01Z")],
    claims: [
        {
            _id: task().target,
            nameSpace: "main",
            createdAt: "2024-02-28T09:00:00Z",
        },
    ],
});

const metric = (report: ReturnType<typeof buildImpactReport>, id: string) => {
    const found = report.metrics.find((item) => item.id === id);
    if (!found) {
        throw new Error(`no metric ${id}`);
    }
    return found;
};

describe("buildImpactReport", () => {
    it("joins tasks to their history, claim review and claim", () => {
        const report = buildImpactReport(oneCheck(), { asOfMs });

        expect(report.asOf).toBe("2026-12-01T00:00:00.000Z");
        expect(report.records).toHaveLength(1);
        expect(report.records[0]).toMatchObject({
            hasHistory: true,
            historyRows: 7,
            publicClaimReviewCount: 1,
            claimSubmittedAt: "2024-02-28T09:00:00.000Z",
            claimSubmittedAtSource: "target.createdAt",
        });
        expect(metric(report, "tasks.withHistory.core").value).toBe(1);
        // submitted 2 March 20:00, published 5 March 14:00
        expect(
            metric(report, "stage.approvalToPublication.medianHours.core").value
        ).toBe(66);
        expect(report.counts).toMatchObject({
            reviewTasks: 1,
            reviewTaskHistoryRows: 7,
            otherHistoryRows: 0,
            orphanHistoryRows: 0,
            claimReviews: 1,
            claimReviewsWithoutTask: 0,
            claims: 1,
            tasksSkipped: {},
        });
    });

    it("treats the pre-2024 target model name as the same target", () => {
        const input = oneCheck();
        input.histories = input.histories.map((history) => ({
            ...history,
            targetModel: "ClaimReviewTask",
        }));

        const report = buildImpactReport(input, { asOfMs });

        expect(report.counts.reviewTaskHistoryRows).toBe(7);
        expect(report.records[0].historyRows).toBe(7);
    });

    it("counts rows it cannot attach instead of dropping them silently", () => {
        const input = oneCheck();
        input.histories.push(
            row({
                at: "2024-03-06T10:00:00Z",
                type: "hide",
                before: null,
                after: null,
                targetModel: "ClaimReview",
            }),
            row({
                at: "2024-03-07T10:00:00Z",
                type: "assigned",
                before: null,
                after: { assigned: "undraft" },
                targetId: oid("2024-03-07T09:00:00Z", 7),
            })
        );
        input.claimReviews.push(
            publicReview("2024-04-01T00:00:00Z", "f".repeat(32))
        );

        const { counts, records } = buildImpactReport(input, { asOfMs });

        expect(counts.otherHistoryRows).toBe(1);
        expect(counts.orphanHistoryRows).toBe(1);
        expect(counts.claimReviewsWithoutTask).toBe(1);
        expect(records[0].historyRows).toBe(7);
    });

    it("leaves the claim metrics not computable when claims were not exported", () => {
        const input = oneCheck();
        delete input.claims;

        const report = buildImpactReport(input, { asOfMs });

        expect(report.counts.claims).toBeNull();
        // Without the claim row, the submission time is read from the
        // target's ObjectId and the record says so.
        expect(report.records[0].claimSubmittedAtSource).toBe("target._id");
        const claimMetrics = report.metrics.filter(
            (item) => item.unit === "claims"
        );
        expect(claimMetrics.length).toBeGreaterThan(0);
        expect(claimMetrics.every((item) => item.value === null)).toBe(true);
    });

    it("skips a task created after the cut-off and says so", () => {
        const input = oneCheck();
        const lateId = oid("2026-12-05T10:00:00Z", 5);
        input.reviewTasks.push(
            task({
                _id: lateId,
                data_hash: "a".repeat(32),
                createdAt: "2026-12-05T10:00:00.000Z",
            })
        );

        const report = buildImpactReport(input, { asOfMs });

        expect(report.records).toHaveLength(1);
        expect(report.counts.tasksSkipped).toEqual({
            "created-after-cut-off": 1,
        });
    });

    it("tests each quoted figure at the figure's own date, not the export's", () => {
        const input = oneCheck();
        // A second finished check, created after the July 2026 analysis.
        const lateId = oid("2026-09-01T10:00:00Z", 9);
        input.reviewTasks.push(
            task({
                _id: lateId,
                data_hash: "b".repeat(32),
                createdAt: "2026-09-01T10:00:00.000Z",
            })
        );
        input.histories.push(
            row({
                at: "2026-09-01T10:00:00Z",
                type: "assigned",
                before: null,
                after: { assigned: "undraft" },
                targetId: lateId,
            })
        );

        const report = buildImpactReport(input, { asOfMs });
        const withHistory = report.reconciliation.find(
            (item) => item.id === "tasks-with-history"
        );

        expect(metric(report, "tasks.withHistory.core").value).toBe(2);
        expect(withHistory).toMatchObject({
            expected: 443,
            status: "corrected",
            computed: 1,
        });
        expect(withHistory?.note).not.toContain("not at the figure's own date");
    });

    it("flags a quoted figure dated after the export", () => {
        const report = buildImpactReport(oneCheck(), {
            asOfMs,
            expectedClaims: [
                {
                    id: "future",
                    statement: "one task has history",
                    expected: 1,
                    tolerance: 0,
                    metricId: "tasks.withHistory.core",
                    asOf: "2027-01-31",
                    source: "test",
                },
            ],
        });

        expect(report.reconciliation).toHaveLength(1);
        expect(report.reconciliation[0]).toMatchObject({
            status: "reproduced",
            computed: 1,
        });
        expect(report.reconciliation[0].note).toContain(
            "Tested at 2026-12-01T00:00:00.000Z, not at the figure's own date."
        );
    });

    it("gives one person the same token across tasks and never the user id", () => {
        const input = oneCheck();
        const second = oid("2024-04-01T10:00:00Z", 4);
        input.reviewTasks.push(
            task({ _id: second, data_hash: "c".repeat(32) })
        );
        input.histories.push(
            row({
                at: "2024-04-01T10:00:00Z",
                type: "assigned",
                before: null,
                after: { assigned: "undraft" },
                targetId: second,
            })
        );

        const { records } = buildImpactReport(input, { asOfMs });
        const serialized = JSON.stringify(records);

        expect(records[1].actorTokens).toHaveLength(1);
        expect(records[0].actorTokens).toContain(records[1].actorTokens[0]);
        expect(serialized).not.toMatch(/[abcd]{23}\d/);
    });
});
