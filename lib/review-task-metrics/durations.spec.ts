import {
    completeFlowRows,
    row,
    SHAPE_FIXTURES,
    task,
} from "./fixtures/history-shapes";
import { computeCycleMetrics, computeStageDurations } from "./durations";
import { reconstructTimeline } from "./timeline";
import { canonicalTimestamps } from "./timestamps";

const HOUR = 60 * 60 * 1000;
const ms = (iso: string) => Date.parse(iso);

function measure(
    rows = completeFlowRows(),
    publishedAt: string | null = "2024-03-05T15:00:00Z",
    theTask = task()
) {
    const timeline = reconstructTimeline(theTask, rows);
    const stages = computeStageDurations(timeline.stateHistory);
    const timestamps = canonicalTimestamps({
        task: theTask,
        stateHistory: timeline.stateHistory,
        claimReviews: publishedAt ? [{ _id: "x", date: publishedAt }] : [],
        target: { _id: theTask.target, createdAt: "2024-02-28T09:00:00Z" },
    });
    return {
        stages,
        cycle: computeCycleMetrics(
            timeline.stateHistory,
            stages,
            timestamps,
            timeline.taskCreatedAtMs
        ),
    };
}

describe("computeStageDurations", () => {
    it("credits each state with the time until the next step, visits summed", () => {
        // 03-01 10:00 assigned, 16:00 reported, 17:00 cross-checking,
        // 03-02 17:00 addComment, 18:00 reported, 20:00 submitted,
        // 03-05 14:00 published
        const { stages } = measure();

        expect(stages.dwellMs).toEqual({
            assigned: 6 * HOUR,
            reported: 1 * HOUR + 2 * HOUR,
            "cross-checking": 24 * HOUR,
            addCommentCrossChecking: 1 * HOUR,
            submitted: 66 * HOUR,
        });
        expect(stages.entries).toMatchObject({ reported: 2, published: 1 });
        expect(stages.firstEnteredAtMs.reported).toBe(
            ms("2024-03-01T16:00:00Z")
        );
        expect(stages.unattributedMs).toBe(0);
    });

    it("an open last state has no duration: it is backlog, not a stage time", () => {
        const { stages } = measure(completeFlowRows().slice(0, 2));

        expect(stages.dwellMs).toEqual({ assigned: 6 * HOUR });
    });

    it("time across a missing step is unattributed, not given to a state", () => {
        const { stages } = measure([
            row({
                at: "2024-03-01T10:00:00Z",
                type: "assigned",
                before: null,
                after: { assigned: "undraft" },
            }),
            row({
                at: "2024-03-02T10:00:00Z",
                type: "published",
                before: "submitted",
                after: "published",
            }),
        ]);

        expect(stages.dwellMs).toEqual({});
        expect(stages.unattributedMs).toBe(24 * HOUR);
    });

    it("draft saves do not split the time in `assigned`", () => {
        const fixture = SHAPE_FIXTURES[1];
        const timeline = reconstructTimeline(fixture.task, fixture.rows);

        expect(computeStageDurations(timeline.stateHistory).dwellMs).toEqual({
            assigned: 6 * HOUR,
        });
    });
});

describe("computeCycleMetrics", () => {
    it("measures the cycle of a complete task", () => {
        const { cycle } = measure();

        expect(cycle).toEqual({
            assignmentToReportMs: 6 * HOUR,
            crossCheckMs: 25 * HOUR,
            approvalToPublicationMs: 66 * HOUR,
            internalPublishedToPublicReviewMs: 1 * HOUR,
            // task created 03-01 10:00, claim 02-28 09:00
            taskCreatedToInternalPublishedMs: 100 * HOUR,
            taskCreatedToPublicReviewMs: 101 * HOUR,
            claimSubmittedToInternalPublishedMs: 149 * HOUR,
            claimSubmittedToPublicReviewMs: 150 * HOUR,
            rejections: 0,
            reworks: 0,
            releases: 0,
            crossChecked: true,
        });
    });

    it("approval → publication runs from the first submission through a rejection and rework", () => {
        const UNDRAFT = { assigned: "undraft" };
        const { cycle } = measure(
            [
                row({
                    at: "2024-03-01T10:00:00Z",
                    type: "assigned",
                    before: null,
                    after: UNDRAFT,
                }),
                row({
                    at: "2024-03-01T12:00:00Z",
                    type: "published",
                    before: UNDRAFT,
                    after: "reported",
                }),
                row({
                    at: "2024-03-01T13:00:00Z",
                    type: "published",
                    before: "reported",
                    after: "submitted",
                }),
                row({
                    at: "2024-03-02T13:00:00Z",
                    type: "published",
                    before: "submitted",
                    after: "rejected",
                }),
                row({
                    at: "2024-03-02T13:30:00Z",
                    type: "assigned",
                    before: "rejected",
                    after: UNDRAFT,
                }),
                row({
                    at: "2024-03-02T15:30:00Z",
                    type: "published",
                    before: UNDRAFT,
                    after: "reported",
                }),
                row({
                    at: "2024-03-02T16:00:00Z",
                    type: "published",
                    before: "reported",
                    after: "submitted",
                }),
                row({
                    at: "2024-03-03T01:00:00Z",
                    type: "published",
                    before: "submitted",
                    after: "published",
                }),
            ],
            null
        );

        expect(cycle).toMatchObject({
            approvalToPublicationMs: 36 * HOUR,
            assignmentToReportMs: 2 * HOUR,
            crossCheckMs: null,
            crossChecked: false,
            rejections: 1,
            reworks: 1,
            internalPublishedToPublicReviewMs: null,
            taskCreatedToPublicReviewMs: null,
        });
    });

    it("no submission (Informative News) means no approval → publication", () => {
        const UNDRAFT = { assigned: "undraft" };
        const { cycle } = measure([
            row({
                at: "2024-03-01T10:00:00Z",
                type: "assigned",
                before: null,
                after: UNDRAFT,
            }),
            row({
                at: "2024-03-01T12:00:00Z",
                type: "published",
                before: UNDRAFT,
                after: "reported",
            }),
            row({
                at: "2024-03-01T13:00:00Z",
                type: "published",
                before: "reported",
                after: "published",
            }),
        ]);

        expect(cycle.approvalToPublicationMs).toBeNull();
        expect(cycle.taskCreatedToInternalPublishedMs).toBe(3 * HOUR);
    });

    it("a public review older than the internal step gives a negative gap, kept as it is", () => {
        const { cycle } = measure(completeFlowRows(), "2024-03-05T12:00:00Z");

        expect(cycle.internalPublishedToPublicReviewMs).toBe(-2 * HOUR);
    });

    it("counts a task given back to the queue as a release", () => {
        const fixture = SHAPE_FIXTURES[7];
        const { cycle } = measure(fixture.rows, null, fixture.task);

        expect(cycle).toMatchObject({ releases: 1, reworks: 0 });
    });
});
