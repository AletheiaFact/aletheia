/**
 * One fixture per shape a ReviewTask history row (or a task's whole trail)
 * can have in production, with the code path that writes it. SYNTHETIC: ids,
 * users and dates are made up. RECORD_SHAPES in timeline.ts names each shape.
 */
import type { HistoryRowInput, ReviewTaskInput } from "../types";

/** A valid ObjectId whose timestamp is `iso` and whose tail is `n`. */
export function oid(iso: string, n: number): string {
    const seconds = Math.floor(Date.parse(iso) / 1000);
    return (
        seconds.toString(16).padStart(8, "0") + n.toString(16).padStart(16, "0")
    );
}

export const USERS = {
    checker: "aaaaaaaaaaaaaaaaaaaaaaa1",
    secondChecker: "aaaaaaaaaaaaaaaaaaaaaaa2",
    crossChecker: "bbbbbbbbbbbbbbbbbbbbbbb1",
    reviewer: "ccccccccccccccccccccccc1",
    admin: "ddddddddddddddddddddddd1",
};

const TASK_ID = oid("2024-03-01T10:00:00Z", 1);
const TARGET_ID = oid("2024-02-28T09:00:00Z", 2);

let rowCounter = 0;

export interface RowSpec {
    at: string;
    type: string;
    before: unknown;
    after: unknown;
    /** A user id (stored as an ObjectId, as today). Default: the checker. */
    user?: string;
    /** `user` exactly as given, for the shapes that are not an ObjectId. */
    rawUser?: unknown;
    /** Extra fields merged into `details.after` (and `before` when present). */
    reviewData?: Record<string, unknown>;
    beforeReviewData?: Record<string, unknown>;
    targetModel?: string;
    targetId?: string;
}

/** A history row as ReviewTaskEffectsService.recordHistory builds it. */
export function row(spec: RowSpec): HistoryRowInput {
    rowCounter++;
    const reviewData = {
        usersId: [USERS.checker],
        crossCheckerId: null,
        reviewerId: null,
        ...spec.reviewData,
    };
    return {
        _id: oid(spec.at, 0x1000 + rowCounter),
        targetId: spec.targetId ?? TASK_ID,
        targetModel: spec.targetModel ?? "ReviewTask",
        type: spec.type,
        user:
            "rawUser" in spec
                ? spec.rawUser
                : { $oid: spec.user ?? USERS.checker },
        date: spec.at,
        details: {
            after: { ...reviewData, value: spec.after },
            before:
                spec.before === null
                    ? null
                    : {
                          ...reviewData,
                          ...spec.beforeReviewData,
                          value: spec.before,
                      },
        },
    };
}

export function task(
    overrides: Partial<ReviewTaskInput> = {}
): ReviewTaskInput {
    return {
        _id: TASK_ID,
        data_hash: "0123456789abcdef0123456789abcdef",
        nameSpace: "main",
        reportModel: "Fact-checking",
        reviewTaskType: "Claim",
        target: TARGET_ID,
        createdAt: "2024-03-01T10:00:00.000Z",
        updatedAt: "2024-03-01T10:00:00.000Z",
        machine: {
            value: "published",
            context: { reviewData: { usersId: [USERS.checker] } },
        },
        ...overrides,
    };
}

export interface ShapeFixture {
    name: string;
    /** The code path (and period) that writes this shape. */
    writtenBy: string;
    task: ReviewTaskInput;
    rows: HistoryRowInput[];
    /** `from>to` of the expected stateHistory, with each entry's shape. */
    expected: Array<{ step: string; shape: string }>;
}

const UNDRAFT = { assigned: "undraft" };
const DRAFT = { assigned: "draft" };

/** The full fact-checking flow the web app writes today. */
export const completeFlowRows = (): HistoryRowInput[] => [
    row({
        at: "2024-03-01T10:00:00Z",
        type: "assigned",
        before: null,
        after: UNDRAFT,
        user: USERS.admin,
    }),
    row({
        at: "2024-03-01T16:00:00Z",
        type: "published",
        before: UNDRAFT,
        after: "reported",
    }),
    row({
        at: "2024-03-01T17:00:00Z",
        type: "published",
        before: "reported",
        after: "cross-checking",
        reviewData: { crossCheckerId: USERS.crossChecker },
    }),
    row({
        at: "2024-03-02T17:00:00Z",
        type: "published",
        before: "cross-checking",
        after: "addCommentCrossChecking",
        user: USERS.crossChecker,
        reviewData: { crossCheckerId: USERS.crossChecker },
    }),
    row({
        at: "2024-03-02T18:00:00Z",
        type: "published",
        before: "addCommentCrossChecking",
        after: "reported",
        user: USERS.crossChecker,
        reviewData: { crossCheckerId: USERS.crossChecker },
    }),
    row({
        at: "2024-03-02T20:00:00Z",
        type: "published",
        before: "reported",
        after: "submitted",
        reviewData: { reviewerId: USERS.reviewer },
    }),
    row({
        at: "2024-03-05T14:00:00Z",
        type: "published",
        before: "submitted",
        after: "published",
        user: USERS.reviewer,
        reviewData: { reviewerId: USERS.reviewer },
    }),
];

export const SHAPE_FIXTURES: ShapeFixture[] = [
    {
        name: "current web flow, every stage",
        writtenBy:
            "ReviewTaskService.create/update → ReviewTaskEffectsService.recordHistory (POST api/reviewtask), 2023-11-17 →",
        task: task(),
        rows: completeFlowRows(),
        expected: [
            { step: "null>assigned", shape: "create.compound" },
            { step: "assigned>reported", shape: "transition.plain" },
            { step: "reported>cross-checking", shape: "transition.plain" },
            {
                step: "cross-checking>addCommentCrossChecking",
                shape: "transition.plain",
            },
            {
                step: "addCommentCrossChecking>reported",
                shape: "transition.plain",
            },
            { step: "reported>submitted", shape: "transition.plain" },
            { step: "submitted>published", shape: "transition.plain" },
        ],
    },
    {
        name: "draft saves between assignment and report",
        writtenBy:
            "SAVE_DRAFT through POST api/reviewtask, 2022-08-02 → 2026-02-20 (the draft endpoint that replaced it records nothing)",
        task: task({ machine: { value: "reported" } }),
        rows: [
            row({
                at: "2024-03-01T10:00:00Z",
                type: "assigned",
                before: null,
                after: UNDRAFT,
            }),
            row({
                at: "2024-03-01T11:00:00Z",
                type: "draft",
                before: UNDRAFT,
                after: DRAFT,
            }),
            row({
                at: "2024-03-01T12:30:00Z",
                type: "draft",
                before: DRAFT,
                after: DRAFT,
            }),
            row({
                at: "2024-03-01T16:00:00Z",
                type: "published",
                before: DRAFT,
                after: "reported",
            }),
        ],
        expected: [
            { step: "null>assigned", shape: "create.compound" },
            { step: "assigned>reported", shape: "transition.plain" },
        ],
    },
    {
        name: "rejection sent back to the writers",
        writtenBy:
            "ADD_REJECTION_COMMENT then CONFIRM_REJECTION through POST api/reviewtask, 2022-09-22 →",
        task: task({ machine: { value: { assigned: "undraft" } } }),
        rows: [
            row({
                at: "2024-03-01T10:00:00Z",
                type: "assigned",
                before: null,
                after: UNDRAFT,
            }),
            row({
                at: "2024-03-01T16:00:00Z",
                type: "published",
                before: UNDRAFT,
                after: "reported",
            }),
            row({
                at: "2024-03-01T17:00:00Z",
                type: "published",
                before: "reported",
                after: "submitted",
            }),
            row({
                at: "2024-03-02T09:00:00Z",
                type: "published",
                before: "submitted",
                after: "rejected",
                user: USERS.reviewer,
            }),
            row({
                at: "2024-03-02T09:10:00Z",
                type: "assigned",
                before: "rejected",
                after: UNDRAFT,
                user: USERS.reviewer,
            }),
        ],
        expected: [
            { step: "null>assigned", shape: "create.compound" },
            { step: "assigned>reported", shape: "transition.plain" },
            { step: "reported>submitted", shape: "transition.plain" },
            { step: "submitted>rejected", shape: "transition.plain" },
            { step: "rejected>assigned", shape: "transition.compound" },
        ],
    },
    {
        name: "2022 workflow: compound `reported`, no `submitted`, ClaimReviewTask",
        writtenBy:
            "ClaimReviewTaskService._createReviewTaskHistory, 2022-08-02 → 2022-10-26 (targetModel renamed by a migration on 2024-06-18)",
        task: task({
            _id: oid("2022-08-10T10:00:00Z", 1),
            createdAt: "2022-08-10T10:00:00Z",
        }),
        rows: [
            row({
                at: "2022-08-10T10:00:00Z",
                type: "assigned",
                before: null,
                after: UNDRAFT,
                targetModel: "ClaimReviewTask",
            }),
            row({
                at: "2022-08-10T12:00:00Z",
                type: "reported",
                before: DRAFT,
                after: { reported: "undraft" },
                targetModel: "ClaimReviewTask",
            }),
            row({
                at: "2022-08-10T13:00:00Z",
                type: "draft",
                before: { reported: "undraft" },
                after: { reported: "draft" },
                targetModel: "ClaimReviewTask",
            }),
            row({
                at: "2022-08-11T12:00:00Z",
                type: "published",
                before: { reported: "draft" },
                after: "published",
                targetModel: "ClaimReviewTask",
            }),
        ],
        expected: [
            { step: "null>assigned", shape: "create.compound" },
            { step: "assigned>reported", shape: "transition.compound" },
            { step: "reported>published", shape: "transition.plain" },
        ],
    },
    {
        name: "`summarized` step of the full review",
        writtenBy:
            "FULL_REVIEW / FINISH_REPORT through POST api/claimreviewtask, 2022-10-25 → 2023-09-21",
        task: task({
            _id: oid("2023-02-01T10:00:00Z", 1),
            createdAt: "2023-02-01T10:00:00Z",
        }),
        rows: [
            row({
                at: "2023-02-01T10:00:00Z",
                type: "assigned",
                before: null,
                after: UNDRAFT,
                targetModel: "ClaimReviewTask",
            }),
            row({
                at: "2023-02-01T11:00:00Z",
                type: "summarized",
                before: UNDRAFT,
                after: { summarized: "undraft" },
                targetModel: "ClaimReviewTask",
            }),
            row({
                at: "2023-02-01T12:00:00Z",
                type: "draft",
                before: { summarized: "undraft" },
                after: { summarized: "draft" },
                targetModel: "ClaimReviewTask",
            }),
            row({
                at: "2023-02-01T15:00:00Z",
                type: "published",
                before: { summarized: "draft" },
                after: "reported",
                targetModel: "ClaimReviewTask",
            }),
        ],
        expected: [
            { step: "null>assigned", shape: "create.compound" },
            { step: "assigned>summarized", shape: "transition.compound" },
            { step: "summarized>reported", shape: "transition.plain" },
        ],
    },
    {
        name: "verification request: plain value from the first row",
        writtenBy:
            "ASSIGN_REQUEST / PUBLISH / RESET of the Request workflow through POST api/reviewtask, 2024-06 →",
        task: task({
            reportModel: "Request",
            reviewTaskType: "VerificationRequest",
            machine: { value: "assignedRequest" },
        }),
        rows: [
            row({
                at: "2024-03-01T10:00:00Z",
                type: "published",
                before: null,
                after: "assignedRequest",
            }),
            row({
                at: "2024-03-01T11:00:00Z",
                type: "published",
                before: "assignedRequest",
                after: "published",
            }),
            row({
                at: "2024-03-01T12:00:00Z",
                type: "published",
                before: "published",
                after: "assignedRequest",
            }),
        ],
        expected: [
            { step: "null>assignedRequest", shape: "create.plain" },
            { step: "assignedRequest>published", shape: "transition.plain" },
            { step: "published>assignedRequest", shape: "transition.plain" },
        ],
    },
    {
        name: "task created without a row, first row starts from plain `assigned`",
        writtenBy:
            "ReviewTaskService.saveDraft auto-create (2026-03-25 →, no row; plain `assigned` until 2026-10-21), then FINISH_REPORT",
        task: task({
            _id: oid("2026-04-01T10:00:00Z", 1),
            createdAt: "2026-04-01T10:00:00Z",
            reportModel: "Informative News",
            machine: { value: "reported" },
        }),
        rows: [
            row({
                at: "2026-04-01T13:00:00Z",
                type: "published",
                before: "assigned",
                after: "reported",
            }),
        ],
        expected: [
            { step: "null>assigned", shape: "inferred.initial" },
            { step: "assigned>reported", shape: "transition.plain" },
        ],
    },
    {
        name: "work queue: enqueued without a row, taken, released, taken again",
        writtenBy:
            "ReviewTaskQueueService.enqueueUnassigned (no row) and transitionAtomically (MCP task queue), 2026-10-21 →",
        task: task({
            _id: oid("2026-11-01T08:00:00Z", 1),
            createdAt: "2026-11-01T08:00:00Z",
            machine: { value: { assigned: "undraft" } },
        }),
        rows: [
            row({
                at: "2026-11-02T09:00:00Z",
                type: "assigned",
                before: "unassigned",
                after: UNDRAFT,
                beforeReviewData: { usersId: [] },
            }),
            row({
                at: "2026-11-02T10:00:00Z",
                type: "published",
                before: DRAFT,
                after: "unassigned",
                reviewData: { usersId: [] },
                beforeReviewData: { usersId: [USERS.checker] },
            }),
            row({
                at: "2026-11-03T09:00:00Z",
                type: "assigned",
                before: "unassigned",
                after: UNDRAFT,
                user: USERS.secondChecker,
                reviewData: { usersId: [USERS.secondChecker] },
                beforeReviewData: { usersId: [] },
            }),
        ],
        expected: [
            { step: "null>unassigned", shape: "inferred.initial" },
            { step: "unassigned>assigned", shape: "transition.compound" },
            { step: "assigned>unassigned", shape: "transition.plain" },
            { step: "unassigned>assigned", shape: "transition.compound" },
        ],
    },
    {
        name: "work queue backlog states and a publish that was reverted and retried",
        writtenBy:
            "ReviewStages (selectCrossChecker / selectReviewer hand-offs) and ReviewTaskQueueService.publishSubmitted, whose revert to `submitted` records nothing, 2026-10-21 →",
        task: task({
            _id: oid("2026-11-01T08:00:00Z", 1),
            createdAt: "2026-11-01T08:00:00Z",
        }),
        rows: [
            row({
                at: "2026-11-01T08:00:00Z",
                type: "assigned",
                before: null,
                after: UNDRAFT,
            }),
            row({
                at: "2026-11-01T10:00:00Z",
                type: "published",
                before: DRAFT,
                after: "reported",
            }),
            row({
                at: "2026-11-01T10:05:00Z",
                type: "published",
                before: "reported",
                after: "selectCrossChecker",
            }),
            row({
                at: "2026-11-01T12:00:00Z",
                type: "published",
                before: "selectCrossChecker",
                after: "cross-checking",
            }),
            row({
                at: "2026-11-01T13:00:00Z",
                type: "published",
                before: "cross-checking",
                after: "selectReviewer",
            }),
            row({
                at: "2026-11-01T15:00:00Z",
                type: "published",
                before: "selectReviewer",
                after: "submitted",
            }),
            row({
                at: "2026-11-02T15:00:00Z",
                type: "published",
                before: "submitted",
                after: "published",
            }),
            row({
                at: "2026-11-02T16:00:00Z",
                type: "published",
                before: "submitted",
                after: "published",
            }),
        ],
        expected: [
            { step: "null>assigned", shape: "create.compound" },
            { step: "assigned>reported", shape: "transition.plain" },
            { step: "reported>selectCrossChecker", shape: "transition.plain" },
            {
                step: "selectCrossChecker>cross-checking",
                shape: "transition.plain",
            },
            {
                step: "cross-checking>selectReviewer",
                shape: "transition.plain",
            },
            { step: "selectReviewer>submitted", shape: "transition.plain" },
            { step: "submitted>published", shape: "transition.plain" },
            { step: "submitted>published", shape: "transition.plain" },
        ],
    },
];
