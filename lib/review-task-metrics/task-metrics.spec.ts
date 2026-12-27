import {
    completeFlowRows,
    oid,
    row,
    task,
    USERS,
} from "./fixtures/history-shapes";
import {
    buildTaskMetrics,
    createSequentialPseudonymizer,
} from "./task-metrics";

const HOUR = 60 * 60 * 1000;
const ms = (iso: string) => Date.parse(iso);
const asOfMs = ms("2026-07-03T23:59:59.999Z");
const snapshotAtMs = ms("2026-12-01T00:00:00Z");
const review = {
    _id: oid("2024-03-05T14:00:02Z", 9),
    date: "2024-03-05T14:00:02Z",
    isPublished: true,
};

describe("buildTaskMetrics (INST-8, #2498)", () => {
    it("flattens a complete task into one record", () => {
        const { record } = buildTaskMetrics(
            {
                task: task(),
                historyRows: completeFlowRows(),
                claimReviews: [review],
            },
            { asOfMs, snapshotAtMs }
        );

        expect(record).toMatchObject({
            nameSpace: "main",
            isCore: true,
            namespaceType: "core",
            reportModel: "Fact-checking",
            asOf: "2026-07-03T23:59:59.999Z",
            taskCreatedAt: "2024-03-01T10:00:00.000Z",
            cohortYear: 2024,
            claimSubmittedAt: "2024-02-28T09:00:00.000Z",
            claimSubmittedAtSource: "target._id",
            firstAssignedAt: "2024-03-01T10:00:00.000Z",
            firstSubmittedAt: "2024-03-02T20:00:00.000Z",
            internalPublishedAt: "2024-03-05T14:00:00.000Z",
            publishedAt: "2024-03-05T14:00:02.000Z",
            claimReviewId: review._id,
            claimReviewCount: 1,
            stateAtCutOff: "published",
            stateSource: "history",
            isOpen: false,
            hasHistory: true,
            historyRows: 7,
            transitions: 6,
            typeFallbackRows: 5,
            // The first row typed "published" is the move to `reported`.
            firstTypePublishedAt: "2024-03-01T16:00:00.000Z",
            dwellMs_assigned: 6 * HOUR,
            dwellMs_submitted: 66 * HOUR,
            dwellMs_crossChecking: 24 * HOUR,
            dwellMs_unassigned: null,
            approvalToPublicationMs: 66 * HOUR,
            internalPublishedToPublicReviewMs: 2000,
            crossChecked: true,
            flags: [],
        });
    });

    it("carries no user id: people are opaque tokens, the same person the same token", () => {
        const pseudonymize = createSequentialPseudonymizer();
        const input = {
            task: task(),
            historyRows: completeFlowRows(),
            claimReviews: [],
        };
        const first = buildTaskMetrics(input, { asOfMs, pseudonymize }).record!;
        const second = buildTaskMetrics(
            {
                ...input,
                task: task({
                    _id: oid("2024-04-01T00:00:00Z", 7),
                    createdAt: undefined,
                }),
                historyRows: completeFlowRows().slice(1, 2),
            },
            { asOfMs, pseudonymize }
        ).record!;

        // admin created it, the checker wrote 3 rows, cross-checker 2, reviewer 1
        expect(first.actorTokens).toEqual(["u1", "u2", "u3", "u4"]);
        expect(first.actorRows).toEqual([1, 3, 2, 1]);
        expect(first.actorLastActivityMs[1]).toBe(ms("2024-03-02T20:00:00Z"));
        expect(first.assigneeTokens).toEqual(["u2"]);
        expect(second.actorTokens).toEqual(["u2"]);
        for (const id of Object.values(USERS)) {
            expect(JSON.stringify([first, second])).not.toContain(id);
        }
    });

    it("a machine client's rows are counted apart, not as a person", () => {
        const { record } = buildTaskMetrics(
            {
                task: task({ machine: { value: "reported" } }),
                historyRows: [
                    row({
                        at: "2024-03-01T10:00:00Z",
                        type: "assigned",
                        before: null,
                        after: { assigned: "undraft" },
                        rawUser: { isM2M: true, clientId: "agent-1" },
                    }),
                    row({
                        at: "2024-03-01T12:00:00Z",
                        type: "published",
                        before: { assigned: "undraft" },
                        after: "reported",
                    }),
                ],
                claimReviews: [],
            },
            { asOfMs }
        );

        expect(record).toMatchObject({
            integrationRows: 1,
            actorTokens: ["u1"],
            actorRows: [1],
        });
    });

    it("measures an open task as of the cut-off", () => {
        const { record } = buildTaskMetrics(
            {
                task: task({
                    machine: { value: "published" },
                    updatedAt: "2026-08-01T00:00:00Z",
                }),
                historyRows: [
                    ...completeFlowRows().slice(0, 2),
                    row({
                        at: "2026-08-01T00:00:00Z",
                        type: "published",
                        before: "reported",
                        after: "published",
                    }),
                ],
                claimReviews: [{ ...review, date: "2026-08-01T00:00:01Z" }],
            },
            { asOfMs: ms("2024-03-11T16:00:00Z"), snapshotAtMs }
        );

        expect(record).toMatchObject({
            stateAtCutOff: "reported",
            isOpen: true,
            lastActivityAt: "2024-03-01T16:00:00.000Z",
            idleDays: 10,
            internalPublishedAt: null,
            publishedAt: null,
            historyRows: 2,
            // The form's content is the export's, not the cut-off's.
            hasReviewContent: null,
        });
    });

    it("says whether an open task's form has content when the document is current", () => {
        const build = (reviewData: Record<string, unknown>) =>
            buildTaskMetrics(
                {
                    task: task({
                        machine: {
                            value: { assigned: "draft" },
                            context: { reviewData },
                        },
                    }),
                    historyRows: [],
                    claimReviews: [],
                },
                { asOfMs: snapshotAtMs, snapshotAtMs }
            ).record!.hasReviewContent;

        expect(build({ usersId: [] })).toBeNull();
        expect(build({ summary: "", report: "", classification: "" })).toBe(
            false
        );
        expect(
            build({ summary: "a checked sentence", classification: "" })
        ).toBe(true);
    });

    it("classifies the namespace with the map it is given", () => {
        const build = (nameSpace: string) =>
            buildTaskMetrics(
                {
                    task: task({ nameSpace }),
                    historyRows: [],
                    claimReviews: [],
                },
                { asOfMs, namespaceMap: { "ufsc-jornalismo": "hub" } }
            ).record!;

        expect(build("ufsc-jornalismo")).toMatchObject({
            isCore: false,
            namespaceType: "hub",
            namespaceTypeSource: "map",
        });
        expect(build("test-environment")).toMatchObject({
            namespaceType: "test",
            namespaceTypeSource: "default-rule",
        });
        expect(build("somewhere")).toMatchObject({
            namespaceType: "unclassified",
        });
    });

    it("counts unreadable rows as history and keeps the task", () => {
        const broken = row({
            at: "2024-03-01T12:00:00Z",
            type: "published",
            before: "reported",
            after: "archived",
        });
        const { record } = buildTaskMetrics(
            { task: task(), historyRows: [broken], claimReviews: [] },
            { asOfMs }
        );

        expect(record).toMatchObject({
            hasHistory: true,
            historyRows: 1,
            unrecognisedRows: 1,
            transitions: 0,
        });
    });

    it("skips, with a reason, a task it cannot identify or that did not exist yet", () => {
        const input = { historyRows: [], claimReviews: [] };

        expect(
            buildTaskMetrics({ ...input, task: task({ _id: 12 }) }, { asOfMs })
                .skipped
        ).toBe("task-id-unreadable");
        expect(
            buildTaskMetrics(
                { ...input, task: task() },
                { asOfMs: ms("2024-01-01T00:00:00Z") }
            ).skipped
        ).toBe("created-after-cut-off");
    });
});
