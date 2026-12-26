import { ReviewTaskStates } from "../../src/machines/reviewTask/enums";
import {
    completeFlowRows,
    oid,
    row,
    SHAPE_FIXTURES,
    task,
    USERS,
} from "./fixtures/history-shapes";
import {
    KNOWN_STATES,
    RECORD_SHAPES,
    reconstructTimeline,
    REJECT_REASONS,
} from "./timeline";

const UNDRAFT = { assigned: "undraft" };
const DRAFT = { assigned: "draft" };
const ms = (iso: string) => Date.parse(iso);
const steps = (result: ReturnType<typeof reconstructTimeline>) =>
    result.stateHistory.map((entry) => `${entry.from}>${entry.to}`);

describe("reconstructTimeline: one fixture per production record shape", () => {
    it.each(SHAPE_FIXTURES)("$name", (fixture) => {
        const result = reconstructTimeline(fixture.task, fixture.rows);

        expect(
            result.stateHistory.map((entry) => ({
                step: `${entry.from}>${entry.to}`,
                shape: entry.shape,
            }))
        ).toEqual(fixture.expected);
        expect(result.rejected).toEqual([]);
    });

    it("the fixtures cover every record shape", () => {
        const draftSaves = reconstructTimeline(
            SHAPE_FIXTURES[1].task,
            SHAPE_FIXTURES[1].rows
        ).events.map((event) => event.shape);
        const sameState = reconstructTimeline(task(), [
            row({
                at: "2024-03-01T10:00:00Z",
                type: "published",
                before: null,
                after: "reported",
            }),
            row({
                at: "2024-03-01T11:00:00Z",
                type: "published",
                before: "reported",
                after: "reported",
            }),
        ]).events.map((event) => event.shape);
        const seen = new Set([
            ...SHAPE_FIXTURES.flatMap((fixture) =>
                fixture.expected.map((entry) => entry.shape)
            ),
            ...draftSaves,
            ...sameState,
        ]);

        expect([...seen].sort()).toEqual(Object.keys(RECORD_SHAPES).sort());
    });

    it("knows every state of today's machine", () => {
        for (const state of Object.values(ReviewTaskStates)) {
            expect(KNOWN_STATES).toContain(state);
        }
    });
});

describe("reconstructTimeline: `type` is not the state", () => {
    it("reads the state from details.after.value; 5 of 7 rows of a full flow say `published` without being it", () => {
        const result = reconstructTimeline(task(), completeFlowRows());
        const published = result.stateHistory.filter(
            (entry) => entry.to === "published"
        );

        expect(published).toHaveLength(1);
        expect(published[0].at).toBe("2024-03-05T14:00:00.000Z");
        expect(
            result.stateHistory.filter((entry) =>
                entry.flags.includes("typeFallback")
            )
        ).toHaveLength(5);
    });

    it("flags the short-lived `update` default and a type no value explains", () => {
        const result = reconstructTimeline(task(), [
            row({
                at: "2022-08-02T16:40:00Z",
                type: "assigned",
                before: null,
                after: UNDRAFT,
            }),
            row({
                at: "2022-08-02T16:45:00Z",
                type: "update",
                before: UNDRAFT,
                after: "published",
            }),
            row({
                at: "2022-08-02T16:50:00Z",
                type: "create",
                before: "published",
                after: "published",
            }),
        ]);

        expect(result.events.map((event) => event.flags)).toEqual([
            [],
            ["typeUpdate"],
            ["typeUnexpected"],
        ]);
        expect(steps(result)).toEqual(["null>assigned", "assigned>published"]);
    });

    it("ignores the indexed keys a spread target id leaves in details", () => {
        const [created] = completeFlowRows();
        const spread = Object.fromEntries(
            [..."65df0e10aaaaaaaaaaaaaaaa"].entries()
        );
        created.details = {
            before: null,
            after: {
                ...(created.details!.after as object),
                ...spread,
                value: UNDRAFT,
            },
        };

        expect(steps(reconstructTimeline(task(), [created]))).toEqual([
            "null>assigned",
        ]);
    });
});

describe("reconstructTimeline: saves that are not transitions", () => {
    it("draft saves stay in `events` as activity and out of stateHistory", () => {
        const fixture = SHAPE_FIXTURES[1];
        const result = reconstructTimeline(fixture.task, fixture.rows);

        expect(result.events.map((event) => event.kind)).toEqual([
            "creation",
            "draftSave",
            "draftSave",
            "transition",
        ]);
        expect(result.stateHistory).toHaveLength(2);
    });

    it("a re-assignment inside a state is flagged and does not restart the state", () => {
        const result = reconstructTimeline(
            task({ machine: { value: UNDRAFT } }),
            [
                row({
                    at: "2024-03-01T10:00:00Z",
                    type: "assigned",
                    before: null,
                    after: UNDRAFT,
                }),
                row({
                    at: "2024-03-03T10:00:00Z",
                    type: "assigned",
                    before: UNDRAFT,
                    after: UNDRAFT,
                    user: USERS.admin,
                    reviewData: { usersId: [USERS.secondChecker] },
                    beforeReviewData: { usersId: [USERS.checker] },
                }),
            ]
        );

        expect(result.events[1]).toMatchObject({
            kind: "sameStateUpdate",
            shape: "update.sameState",
            flags: ["reassigned"],
        });
        expect(steps(result)).toEqual(["null>assigned"]);
        expect(result.assigneeIds).toEqual([USERS.secondChecker]);
    });

    it("a re-assignment from a later state is a transition back to `assigned`", () => {
        const result = reconstructTimeline(
            task({ machine: { value: UNDRAFT } }),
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
                    at: "2024-03-02T12:00:00Z",
                    type: "assigned",
                    before: "reported",
                    after: UNDRAFT,
                    user: USERS.admin,
                    reviewData: { usersId: [USERS.secondChecker] },
                    beforeReviewData: { usersId: [USERS.checker] },
                }),
            ]
        );

        expect(steps(result)).toEqual([
            "null>assigned",
            "assigned>reported",
            "reported>assigned",
        ]);
        expect(result.stateHistory[2].flags).toContain("reassigned");
    });
});

describe("reconstructTimeline: steps that were never recorded", () => {
    it("a task with no history takes its state from the document", () => {
        const result = reconstructTimeline(
            task({ machine: { value: DRAFT } }),
            []
        );

        expect(result.stateHistory).toEqual([]);
        expect(result.stateAtCutOff).toEqual({
            state: "assigned",
            substate: "draft",
            source: "document",
        });
        expect(result.flags).toEqual(["noHistory"]);
    });

    it("history=false paths: the document moved on after the last row", () => {
        const result = reconstructTimeline(
            task({ machine: { value: "published" } }),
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
                    after: "submitted",
                }),
            ]
        );

        expect(result.stateAtCutOff).toMatchObject({
            state: "published",
            source: "document",
        });
        expect(result.flags).toEqual(
            expect.arrayContaining([
                "documentStateMismatch",
                "publishedTransitionUnrecorded",
            ])
        );
        expect(
            result.stateHistory.some((entry) => entry.to === "published")
        ).toBe(false);
    });

    it("a missing step between two rows is a chain gap, not a guessed transition", () => {
        const result = reconstructTimeline(task(), [
            row({
                at: "2024-03-01T10:00:00Z",
                type: "assigned",
                before: null,
                after: UNDRAFT,
            }),
            row({
                at: "2024-03-02T10:00:00Z",
                type: "published",
                before: "submitted",
                after: "published",
            }),
        ]);

        expect(steps(result)).toEqual(["null>assigned", "submitted>published"]);
        expect(result.stateHistory[1]).toMatchObject({ chainGap: true });
        expect(result.flags).toContain("chainGap");
    });

    it("a reverted publish that is retried gives two publications and a gap", () => {
        const fixture = SHAPE_FIXTURES[8];
        const result = reconstructTimeline(fixture.task, fixture.rows);
        const publications = result.stateHistory.filter(
            (entry) => entry.to === "published"
        );

        expect(publications.map((entry) => entry.chainGap)).toEqual([
            false,
            true,
        ]);
    });

    it("a first row with a `before` starts the task at its creation, when that is known", () => {
        const fixture = SHAPE_FIXTURES[6];
        const result = reconstructTimeline(fixture.task, fixture.rows);

        expect(result.stateHistory[0]).toMatchObject({
            kind: "inferredInitial",
            to: "assigned",
            at: "2026-04-01T10:00:00.000Z",
            historyId: null,
        });
        expect(result.flags).toContain("historyStartsMidLife");

        const unknownCreation = reconstructTimeline(
            { ...fixture.task, _id: "not-an-id", createdAt: undefined },
            fixture.rows
        );
        expect(steps(unknownCreation)).toEqual(["assigned>reported"]);
        expect(unknownCreation.flags).toContain("initialStateNotInferred");
    });

    it("a row without `before` that is not the first starts from the previous state", () => {
        const result = reconstructTimeline(
            task({ machine: { value: "reported" } }),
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
                    before: null,
                    after: "reported",
                }),
            ]
        );

        expect(steps(result)).toEqual(["null>assigned", "assigned>reported"]);
        expect(result.stateHistory[1].flags).toContain("fromInferred");
    });
});

describe("reconstructTimeline: order and duplicates", () => {
    it("sorts rows by date whatever order they arrive in", () => {
        const rows = completeFlowRows();
        const shuffled = [
            rows[4],
            rows[0],
            rows[6],
            rows[2],
            rows[5],
            rows[1],
            rows[3],
        ];

        expect(reconstructTimeline(task(), shuffled).stateHistory).toEqual(
            reconstructTimeline(task(), rows).stateHistory
        );
    });

    it("rows of the same millisecond follow the chain, not their ids", () => {
        const at = "2024-03-01T12:00:00.000Z";
        const second = row({
            at,
            type: "published",
            before: "reported",
            after: "submitted",
        });
        const first = row({
            at,
            type: "published",
            before: UNDRAFT,
            after: "reported",
        });
        const created = row({
            at: "2024-03-01T10:00:00Z",
            type: "assigned",
            before: null,
            after: UNDRAFT,
        });
        const result = reconstructTimeline(
            task({ machine: { value: "submitted" } }),
            [second, first, created]
        );

        expect(steps(result)).toEqual([
            "null>assigned",
            "assigned>reported",
            "reported>submitted",
        ]);
        expect(result.flags).toEqual([]);
    });

    it("the same step written twice within 2 s is one step", () => {
        const result = reconstructTimeline(
            task({ machine: { value: "reported" } }),
            [
                row({
                    at: "2024-03-01T10:00:00.000Z",
                    type: "assigned",
                    before: null,
                    after: UNDRAFT,
                }),
                row({
                    at: "2024-03-01T10:00:00.400Z",
                    type: "assigned",
                    before: null,
                    after: UNDRAFT,
                    user: USERS.secondChecker,
                }),
                row({
                    at: "2024-03-01T12:00:00.000Z",
                    type: "published",
                    before: UNDRAFT,
                    after: "reported",
                }),
                row({
                    at: "2024-03-01T12:00:01.900Z",
                    type: "published",
                    before: UNDRAFT,
                    after: "reported",
                }),
            ]
        );

        expect(steps(result)).toEqual(["null>assigned", "assigned>reported"]);
        expect(result.duplicateRows).toBe(2);
        expect(result.flags).toEqual(["duplicateRows"]);
    });

    it("the same step repeated later than the window is kept and shows as a gap", () => {
        const result = reconstructTimeline(
            task({ machine: { value: "reported" } }),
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
                    at: "2024-03-01T12:00:03Z",
                    type: "published",
                    before: UNDRAFT,
                    after: "reported",
                }),
            ]
        );

        expect(result.duplicateRows).toBe(0);
        expect(result.stateHistory[2]).toMatchObject({ chainGap: true });
    });
});

describe("reconstructTimeline: who did it", () => {
    it("reads every shape `user` has had", () => {
        const base = {
            type: "published",
            before: "reported",
            after: "reported",
        } as const;
        const result = reconstructTimeline(
            task({ machine: { value: "reported" } }),
            [
                row({
                    at: "2024-03-01T10:00:00Z",
                    type: "published",
                    before: null,
                    after: "reported",
                    rawUser: { $oid: USERS.checker },
                }),
                row({
                    ...base,
                    at: "2024-03-01T10:01:00Z",
                    rawUser: USERS.checker,
                }),
                row({ ...base, at: "2024-03-01T10:02:00Z", rawUser: null }),
                row({
                    ...base,
                    at: "2024-03-01T10:03:00Z",
                    rawUser: {
                        isM2M: true,
                        clientId: "chatbot-1",
                        role: { main: "integration" },
                    },
                }),
                row({
                    ...base,
                    at: "2024-03-01T10:04:00Z",
                    rawUser: "f47ac10b-58cc-4372-a567-0e02b2c3d479",
                }),
                row({
                    ...base,
                    at: "2024-03-01T10:05:00Z",
                    rawUser: {
                        _id: USERS.admin,
                        name: "A Person",
                        email: "a@example.org",
                    },
                }),
                row({
                    ...base,
                    at: "2024-03-01T10:06:00Z",
                    rawUser: [USERS.checker],
                }),
                row({
                    ...base,
                    at: "2024-03-01T10:07:00Z",
                    rawUser: [USERS.checker, USERS.admin],
                }),
                row({ ...base, at: "2024-03-01T10:08:00Z", rawUser: 42 }),
                row({
                    ...base,
                    at: "2024-03-01T10:09:00Z",
                    rawUser: { toHexString: () => USERS.reviewer },
                }),
            ]
        );

        expect(result.events.map((event) => event.byUserId)).toEqual([
            USERS.checker,
            USERS.checker,
            null,
            "m2m:chatbot-1",
            "m2m:f47ac10b-58cc-4372-a567-0e02b2c3d479",
            USERS.admin,
            USERS.checker,
            null,
            null,
            USERS.reviewer,
        ]);
        expect(
            result.events.map((event) =>
                event.flags.filter((flag) => flag.startsWith("user"))
            )
        ).toEqual([
            [],
            ["userString"],
            ["userNull"],
            ["userM2M"],
            ["userM2M"],
            ["userObject"],
            ["userArray"],
            ["userArray"],
            ["userUnreadable"],
            [],
        ]);
        expect(JSON.stringify(result)).not.toMatch(/A Person|example\.org/);
    });

    it("derives the workflow role from the row itself", () => {
        const result = reconstructTimeline(task(), completeFlowRows());

        expect(result.stateHistory.map((entry) => entry.byRole)).toEqual([
            "other",
            "assignee",
            "assignee",
            "crossChecker",
            "crossChecker",
            "assignee",
            "reviewer",
        ]);
    });
});

describe("reconstructTimeline: when it happened", () => {
    it("reads Extended JSON dates and falls back to createdAt, then to the row id", () => {
        const created = row({
            at: "2024-03-01T10:00:00Z",
            type: "assigned",
            before: null,
            after: UNDRAFT,
        });
        const relaxed = {
            ...row({
                at: "2024-03-01T11:00:00Z",
                type: "draft",
                before: UNDRAFT,
                after: DRAFT,
            }),
            date: { $date: "2024-03-01T11:00:00Z" },
        };
        const canonical = {
            ...row({
                at: "2024-03-01T12:00:00Z",
                type: "draft",
                before: DRAFT,
                after: DRAFT,
            }),
            date: {
                $date: { $numberLong: String(ms("2024-03-01T12:00:00Z")) },
            },
        };
        const fromCreatedAt = {
            ...row({
                at: "2024-03-01T13:00:00Z",
                type: "draft",
                before: DRAFT,
                after: DRAFT,
            }),
            date: undefined,
            createdAt: "2024-03-01T13:00:00Z",
        };
        const fromId = {
            ...row({
                at: "2024-03-01T14:00:00Z",
                type: "draft",
                before: DRAFT,
                after: DRAFT,
            }),
            date: "not a date",
        };
        const result = reconstructTimeline(
            task({ machine: { value: DRAFT } }),
            [created, relaxed, canonical, fromCreatedAt, fromId]
        );

        expect(result.events.map((event) => event.at)).toEqual([
            "2024-03-01T10:00:00.000Z",
            "2024-03-01T11:00:00.000Z",
            "2024-03-01T12:00:00.000Z",
            "2024-03-01T13:00:00.000Z",
            "2024-03-01T14:00:00.000Z",
        ]);
        expect(result.events[3].flags).toEqual(["dateFromCreatedAt"]);
        expect(result.events[4].flags).toEqual(["dateFromObjectId"]);
    });
});

describe("reconstructTimeline: rows it does not understand", () => {
    const good = () =>
        row({
            at: "2024-03-01T10:00:00Z",
            type: "assigned",
            before: null,
            after: UNDRAFT,
        });
    const bad = (change: (target: any) => void) => {
        const target: any = row({
            at: "2024-03-01T12:00:00Z",
            type: "published",
            before: UNDRAFT,
            after: "reported",
        });
        change(target);
        return target;
    };

    it.each([
        ["after-missing", bad((r) => (r.details = { before: null }))],
        ["after-missing", bad((r) => (r.details = null))],
        ["after-value-unreadable", bad((r) => delete r.details.after.value)],
        [
            "after-value-unreadable",
            bad((r) => (r.details.after.value = ["reported"])),
        ],
        [
            "after-value-unreadable",
            bad(
                (r) =>
                    (r.details.after.value = {
                        assigned: "draft",
                        reported: "draft",
                    })
            ),
        ],
        [
            "after-state-unknown",
            bad((r) => (r.details.after.value = "archived")),
        ],
        [
            "before-value-unreadable",
            bad((r) => (r.details.before = { usersId: [] })),
        ],
        [
            "before-value-unreadable",
            bad((r) => (r.details.before = "assigned")),
        ],
        [
            "before-state-unknown",
            bad((r) => (r.details.before.value = { reviewing: "draft" })),
        ],
        [
            "no-timestamp",
            bad((r) => Object.assign(r, { date: null, _id: "x" })),
        ],
    ])(
        "%s: counted and listed, never placed on the timeline",
        (reason, broken) => {
            const result = reconstructTimeline(
                task({ machine: { value: UNDRAFT } }),
                [good(), broken]
            );

            expect(result.rejected).toHaveLength(1);
            expect(result.rejected[0].reason).toBe(reason);
            expect(Object.keys(REJECT_REASONS)).toContain(reason);
            expect(steps(result)).toEqual(["null>assigned"]);
            expect(result.flags).toContain("unrecognisedRows");
        }
    );

    it("says what it saw, truncated", () => {
        const result = reconstructTimeline(task(), [
            bad((r) => (r.details.after.value = "x".repeat(500))),
        ]);

        expect(result.rejected[0].detail).toHaveLength(120);
        expect(result.rejected[0].historyId).toMatch(/^[0-9a-f]{24}$/);
    });
});

describe("reconstructTimeline: as of a cut-off", () => {
    const rows = completeFlowRows;
    const snapshotAtMs = ms("2026-12-01T00:00:00Z");

    it("ignores rows after the cut-off and reports the state the history gives", () => {
        const result = reconstructTimeline(task(), rows(), {
            asOfMs: ms("2024-03-02T00:00:00Z"),
            snapshotAtMs,
        });

        expect(steps(result)).toEqual([
            "null>assigned",
            "assigned>reported",
            "reported>cross-checking",
        ]);
        expect(result.rowsAfterCutOff).toBe(4);
        expect(result.stateAtCutOff).toEqual({
            state: "cross-checking",
            substate: null,
            source: "history",
        });
        expect(result.crossCheckerId).toBe(USERS.crossChecker);
        expect(result.flags).toEqual([]);
    });

    it("a cut-off at the instant of a row includes it", () => {
        const result = reconstructTimeline(task(), rows(), {
            asOfMs: ms("2024-03-05T14:00:00Z"),
            snapshotAtMs,
        });

        expect(result.stateAtCutOff.state).toBe("published");
        expect(result.rowsAfterCutOff).toBe(0);
    });

    it("before the first row of a task that already existed: the state that row left", () => {
        const fixture = SHAPE_FIXTURES[7];
        const result = reconstructTimeline(fixture.task, fixture.rows, {
            asOfMs: ms("2026-11-01T12:00:00Z"),
            snapshotAtMs,
        });

        expect(result.stateAtCutOff).toMatchObject({
            state: "unassigned",
            source: "nextRowBefore",
        });
        expect(result.flags).toEqual(["noHistory"]);
    });

    it("before the creation row: unknown, not guessed", () => {
        const result = reconstructTimeline(task(), rows(), {
            asOfMs: ms("2024-03-01T09:00:00Z"),
            snapshotAtMs,
        });

        expect(result.stateAtCutOff.source).toBe("unknown");
        expect(result.flags).toEqual(["noHistory", "stateUnknownAtCutOff"]);
    });

    it("no row at all and an older cut-off: the document's state, flagged as an assumption", () => {
        const result = reconstructTimeline(
            task({ machine: { value: "unassigned" } }),
            [],
            {
                asOfMs: ms("2025-01-01T00:00:00Z"),
                snapshotAtMs,
            }
        );

        expect(result.stateAtCutOff).toMatchObject({
            state: "unassigned",
            source: "document",
        });
        expect(result.flags).toEqual(["noHistory", "stateAssumedFromDocument"]);
    });

    it("an older cut-off keeps the history's state when the document moved on unrecorded", () => {
        const result = reconstructTimeline(
            task({ machine: { value: "published" } }),
            rows().slice(0, 2),
            {
                asOfMs: ms("2025-01-01T00:00:00Z"),
                snapshotAtMs,
            }
        );

        expect(result.stateAtCutOff).toMatchObject({
            state: "reported",
            source: "history",
        });
        expect(result.flags).toEqual(["documentStateMismatch"]);
    });

    it("drops unreadable rows dated after the cut-off", () => {
        const late = row({
            at: "2024-03-09T10:00:00Z",
            type: "published",
            before: "published",
            after: "archived",
        });
        const result = reconstructTimeline(task(), [...rows(), late], {
            asOfMs: ms("2024-03-06T00:00:00Z"),
            snapshotAtMs,
        });

        expect(result.rejected).toEqual([]);
        expect(result.rowsAfterCutOff).toBe(1);
    });

    it("oid() builds ids that carry their date", () => {
        expect(oid("2024-03-01T10:00:00Z", 1)).toMatch(/^[0-9a-f]{24}$/);
    });
});
