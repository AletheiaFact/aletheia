import type { ClaimRecord } from "../claims";
import type { TaskMetricsRecord } from "../task-metrics";

let counter = 0;

/** A task record with neutral values; a test overrides what it is about. */
export function record(
    overrides: Partial<TaskMetricsRecord> = {}
): TaskMetricsRecord {
    counter++;
    return {
        taskId: counter.toString(16).padStart(24, "0"),
        dataHash: null,
        nameSpace: "main",
        isCore: true,
        namespaceType: "core",
        namespaceTypeSource: "core",
        reportModel: "Fact-checking",
        reviewTaskType: "Claim",
        asOf: "2026-07-03T23:59:59.999Z",
        taskCreatedAt: "2025-05-01T00:00:00.000Z",
        cohortYear: 2025,
        claimSubmittedAt: null,
        claimSubmittedAtSource: null,
        firstAssignedAt: null,
        firstReportedAt: null,
        firstCrossCheckingAt: null,
        firstSubmittedAt: null,
        internalPublishedAt: null,
        internalPublishedCount: 0,
        publishedAt: null,
        publishedAtPolicy: "first",
        claimReviewId: null,
        claimReviewCount: 0,
        publicClaimReviewCount: 0,
        targetDeleted: null,
        stateAtCutOff: "published",
        stateSource: "history",
        isOpen: false,
        lastActivityAt: null,
        idleDays: null,
        hasReviewContent: null,
        hasHistory: true,
        historyRows: 3,
        transitions: 3,
        draftSaves: 0,
        sameStateUpdates: 0,
        duplicateRows: 0,
        unrecognisedRows: 0,
        chainGaps: 0,
        typeFallbackRows: 0,
        firstTypePublishedAt: null,
        unattributedMs: 0,
        dwellMs_unassigned: null,
        dwellMs_assigned: null,
        dwellMs_summarized: null,
        dwellMs_reported: null,
        dwellMs_selectCrossChecker: null,
        dwellMs_crossChecking: null,
        dwellMs_addCommentCrossChecking: null,
        dwellMs_selectReviewer: null,
        dwellMs_submitted: null,
        dwellMs_rejected: null,
        assignmentToReportMs: null,
        crossCheckMs: null,
        approvalToPublicationMs: null,
        internalPublishedToPublicReviewMs: null,
        taskCreatedToInternalPublishedMs: null,
        taskCreatedToPublicReviewMs: null,
        claimSubmittedToInternalPublishedMs: null,
        claimSubmittedToPublicReviewMs: null,
        rejections: 0,
        reworks: 0,
        releases: 0,
        reassignments: 0,
        crossChecked: false,
        integrationRows: 0,
        actorTokens: [],
        actorRows: [],
        actorLastActivityMs: [],
        assigneeTokens: [],
        flags: [],
        ...overrides,
    };
}

export const inNamespace = (
    nameSpace: string,
    namespaceType: TaskMetricsRecord["namespaceType"]
) =>
    ({
        nameSpace,
        isCore: false,
        namespaceType,
        namespaceTypeSource: "map",
    } as const);

export function claim(overrides: Partial<ClaimRecord> = {}): ClaimRecord {
    counter++;
    return {
        claimId: counter.toString(16).padStart(24, "0"),
        nameSpace: "main",
        isCore: true,
        namespaceType: "core",
        createdAt: "2024-05-01T00:00:00.000Z",
        cohortYear: 2024,
        isDeleted: false,
        isHidden: false,
        ...overrides,
    };
}
