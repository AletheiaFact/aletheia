import {
    completeFlowRows,
    row,
    SHAPE_FIXTURES,
    task,
    USERS,
} from "./fixtures/history-shapes";
import { computeStageDurations } from "./durations";
import { isRecord } from "./normalize";
import {
    deriveStageHistory,
    STAGE_HISTORY_ROW_PROJECTION,
    stageHistoryUpdate,
} from "./stage-history";
import { reconstructTimeline } from "./timeline";

const UNDRAFT = { assigned: "undraft" };
const HOUR = 60 * 60 * 1000;

describe("deriveStageHistory", () => {
    it.each(SHAPE_FIXTURES)(
        "$name: every entry of reconstructTimeline, with its stage durations",
        (fixture) => {
            const timeline = reconstructTimeline(fixture.task, fixture.rows);
            const { stageHistory } = deriveStageHistory(
                fixture.task,
                fixture.rows
            );

            expect(stageHistory!.stateHistory).toEqual(
                timeline.stateHistory.map((entry) => ({
                    from: entry.from,
                    to: entry.to,
                    at: new Date(entry.atMs),
                    byUserId: entry.byUserId,
                    byRole: entry.byRole,
                    historyId: entry.historyId,
                    chainGap: entry.chainGap,
                }))
            );
            expect(stageHistory!.stageDurations).toEqual(
                computeStageDurations(timeline.stateHistory)
            );
        }
    );

    it("stores who made each step, in which part, and the row it comes from", () => {
        const rows = completeFlowRows();
        const { stateHistory } = deriveStageHistory(task(), rows).stageHistory!;

        expect(stateHistory[0]).toEqual({
            from: null,
            to: "assigned",
            at: new Date("2024-03-01T10:00:00Z"),
            byUserId: USERS.admin,
            byRole: "other",
            historyId: rows[0]._id,
            chainGap: false,
        });
        expect(stateHistory.map((entry) => entry.byRole)).toEqual([
            "other",
            "assignee",
            "assignee",
            "crossChecker",
            "crossChecker",
            "assignee",
            "reviewer",
        ]);
    });

    it("gives nothing to store for a task without a usable row", () => {
        expect(deriveStageHistory(task(), []).stageHistory).toBeNull();

        const unreadable = deriveStageHistory(task(), [
            row({
                at: "2024-03-01T10:00:00Z",
                type: "published",
                before: null,
                after: "not-a-state",
            }),
        ]);
        expect(unreadable.stageHistory).toBeNull();
        expect(unreadable.timeline.rejected).toHaveLength(1);
    });

    it("keeps a chain with a missing step as the rows say: flagged, nothing made up", () => {
        const { stateHistory, stageDurations } = deriveStageHistory(task(), [
            row({
                at: "2024-03-01T10:00:00Z",
                type: "assigned",
                before: null,
                after: UNDRAFT,
            }),
            row({
                at: "2024-03-03T10:00:00Z",
                type: "published",
                before: "submitted",
                after: "published",
            }),
        ]).stageHistory!;

        expect(
            stateHistory.map(({ from, to, chainGap }) => [from, to, chainGap])
        ).toEqual([
            [null, "assigned", false],
            ["submitted", "published", true],
        ]);
        expect(stageDurations.dwellMs).toEqual({});
        expect(stageDurations.unattributedMs).toBe(48 * HOUR);
    });

    it("marks the first state read from the first row's `before` with no row id", () => {
        const { stateHistory } = deriveStageHistory(
            task({ createdAt: "2024-03-01T07:00:00Z" }),
            [
                row({
                    at: "2024-03-01T10:00:00Z",
                    type: "assigned",
                    before: "unassigned",
                    after: UNDRAFT,
                }),
            ]
        ).stageHistory!;

        expect(stateHistory[0]).toMatchObject({
            from: null,
            to: "unassigned",
            at: new Date("2024-03-01T07:00:00Z"),
            byUserId: null,
            historyId: null,
        });
    });

    it("stores no user id for a machine client, only that it was one", () => {
        const { stateHistory } = deriveStageHistory(task(), [
            row({
                at: "2024-03-01T10:00:00Z",
                type: "assigned",
                before: null,
                after: UNDRAFT,
                rawUser: { isM2M: true, clientId: "some-client" },
            }),
        ]).stageHistory!;

        expect(stateHistory[0]).toMatchObject({
            byUserId: null,
            byRole: "integration",
        });
    });

    it("reads nothing of a row outside STAGE_HISTORY_ROW_PROJECTION", () => {
        // MongoDB's inclusion projection: a value that is not a document
        // (null, a string) under a nested path is left out
        const project = (doc: any, paths: string[]): any => {
            const result: any = {};
            for (const head of new Set(paths.map((p) => p.split(".")[0]))) {
                const nested = paths
                    .filter((path) => path.startsWith(`${head}.`))
                    .map((path) => path.slice(head.length + 1));
                if (nested.length === 0 && head in doc) {
                    result[head] = doc[head];
                } else if (isRecord(doc[head])) {
                    result[head] = project(doc[head], nested);
                }
            }
            return result;
        };
        const paths = ["_id", ...Object.keys(STAGE_HISTORY_ROW_PROJECTION)];

        for (const fixture of SHAPE_FIXTURES) {
            const full = fixture.rows.map((fixtureRow: any) => ({
                ...fixtureRow,
                details: {
                    ...fixtureRow.details,
                    after: { ...fixtureRow.details.after, report: "a report" },
                },
            }));
            const projected = full.map((fullRow) => project(fullRow, paths));

            expect(projected[0].details.after).not.toHaveProperty("report");
            expect(
                deriveStageHistory(fixture.task, projected).stageHistory
            ).toEqual(deriveStageHistory(fixture.task, full).stageHistory);
        }
    });
});

describe("stageHistoryUpdate", () => {
    const { stageHistory } = deriveStageHistory(task(), completeFlowRows());
    const { filter, update } = stageHistoryUpdate(stageHistory!, (hex) => ({
        oid: hex,
    }));

    it("sets both fields, ids through the driver's ObjectId", () => {
        expect(Object.keys(update.$set)).toEqual([
            "stateHistory",
            "stageDurations",
        ]);
        expect(update.$set.stateHistory[0]).toEqual({
            ...stageHistory!.stateHistory[0],
            byUserId: { oid: USERS.admin },
            historyId: { oid: stageHistory!.stateHistory[0].historyId },
        });
        expect(update.$set.stageDurations).toBe(stageHistory!.stageDurations);
    });

    it("keeps null ids null", () => {
        const [first] = stageHistoryUpdate(
            {
                ...stageHistory!,
                stateHistory: [
                    {
                        ...stageHistory!.stateHistory[0],
                        byUserId: null,
                        historyId: null,
                    },
                ],
            },
            (hex) => ({ oid: hex })
        ).update.$set.stateHistory;

        expect(first).toMatchObject({ byUserId: null, historyId: null });
    });

    it("matches only a task whose stored history is not longer", () => {
        expect(filter).toEqual({ "stateHistory.7": { $exists: false } });
    });
});
