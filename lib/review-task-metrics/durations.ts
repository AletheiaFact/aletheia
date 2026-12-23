/**
 * Stage durations and cycle metrics of one task, in the workflow's own
 * states (src/machines/reviewTask/machineWorkflow.ts).
 *
 * Time in a state is the sum of its completed visits: from the row that
 * entered the state to the next row that left it. A visit is only counted
 * when the next row really starts from that state; where a step is missing
 * between two rows (a "chain gap") the time between them is reported as
 * unattributed instead of being credited to either state.
 */
import type { StateHistoryEntry } from "./timeline";
import type { CanonicalTimestamps } from "./timestamps";

/** The three states a cross-check passes through. */
export const CROSS_CHECK_STATES: readonly string[] = [
    "selectCrossChecker",
    "cross-checking",
    "addCommentCrossChecking",
];

export interface StageDurations {
    /** Milliseconds per state, completed visits only. */
    dwellMs: Record<string, number>;
    /** Times each state was entered. */
    entries: Record<string, number>;
    firstEnteredAtMs: Record<string, number>;
    /** Time between two rows with a missing step in between. */
    unattributedMs: number;
}

export interface CycleMetrics {
    /** First `assigned` → first `reported`: researching and writing. */
    assignmentToReportMs: number | null;
    /** Time in the cross-check states, all visits. */
    crossCheckMs: number | null;
    /** First `submitted` → the first `published` after it. */
    approvalToPublicationMs: number | null;
    /** Internal `published` → public claim review. Negative when the review is older. */
    internalPublishedToPublicReviewMs: number | null;
    taskCreatedToInternalPublishedMs: number | null;
    taskCreatedToPublicReviewMs: number | null;
    claimSubmittedToInternalPublishedMs: number | null;
    claimSubmittedToPublicReviewMs: number | null;
    /** Entries into `rejected` (a reviewer sent the report back). */
    rejections: number;
    /** Returns to `assigned` from any later state: rework. */
    reworks: number;
    /** Returns to `unassigned`: the task was given back. */
    releases: number;
    crossChecked: boolean;
}

export function computeStageDurations(
    stateHistory: StateHistoryEntry[]
): StageDurations {
    const result: StageDurations = {
        dwellMs: {},
        entries: {},
        firstEnteredAtMs: {},
        unattributedMs: 0,
    };
    stateHistory.forEach((entry, index) => {
        result.entries[entry.to] = (result.entries[entry.to] ?? 0) + 1;
        if (result.firstEnteredAtMs[entry.to] === undefined) {
            result.firstEnteredAtMs[entry.to] = entry.atMs;
        }
        const next = stateHistory[index + 1];
        if (!next) {
            return;
        }
        const elapsed = next.atMs - entry.atMs;
        if (next.chainGap) {
            result.unattributedMs += elapsed;
        } else {
            result.dwellMs[entry.to] =
                (result.dwellMs[entry.to] ?? 0) + elapsed;
        }
    });
    return result;
}

const span = (from: number | null | undefined, to: number | null | undefined) =>
    from === null || from === undefined || to === null || to === undefined
        ? null
        : to - from;

const positiveSpan = (
    from: number | null | undefined,
    to: number | null | undefined
) => {
    const value = span(from, to);
    return value !== null && value >= 0 ? value : null;
};

export function computeCycleMetrics(
    stateHistory: StateHistoryEntry[],
    stages: StageDurations,
    timestamps: CanonicalTimestamps,
    taskCreatedAtMs: number | null
): CycleMetrics {
    const first = stages.firstEnteredAtMs;
    const firstSubmitted = first.submitted;
    const publishedAfterSubmission =
        firstSubmitted === undefined
            ? undefined
            : stateHistory.find(
                  (entry) =>
                      entry.to === "published" && entry.atMs >= firstSubmitted
              );
    const crossCheckVisited = CROSS_CHECK_STATES.filter(
        (state) => stages.dwellMs[state] !== undefined
    );
    const internal = timestamps.internalPublishedAtMs;
    const published = timestamps.publishedAtMs;

    return {
        assignmentToReportMs: positiveSpan(first.assigned, first.reported),
        crossCheckMs: crossCheckVisited.length
            ? crossCheckVisited.reduce(
                  (sum, state) => sum + stages.dwellMs[state],
                  0
              )
            : null,
        approvalToPublicationMs: span(
            firstSubmitted,
            publishedAfterSubmission?.atMs
        ),
        internalPublishedToPublicReviewMs: span(internal, published),
        taskCreatedToInternalPublishedMs: positiveSpan(
            taskCreatedAtMs,
            internal
        ),
        taskCreatedToPublicReviewMs: positiveSpan(taskCreatedAtMs, published),
        claimSubmittedToInternalPublishedMs: positiveSpan(
            timestamps.claimSubmittedAtMs,
            internal
        ),
        claimSubmittedToPublicReviewMs: positiveSpan(
            timestamps.claimSubmittedAtMs,
            published
        ),
        rejections: stages.entries.rejected ?? 0,
        reworks: stateHistory.filter(
            (entry) =>
                entry.to === "assigned" &&
                entry.from !== null &&
                entry.from !== "unassigned"
        ).length,
        releases: stateHistory.filter(
            (entry) => entry.to === "unassigned" && entry.from !== null
        ).length,
        crossChecked: (stages.entries["cross-checking"] ?? 0) > 0,
    };
}
