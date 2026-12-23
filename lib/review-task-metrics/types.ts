/**
 * Input rows, as loosely as they arrive. Ids and dates may be mongoose /
 * BSON objects, plain strings or Extended JSON; normalize.ts reads them.
 * Only the fields listed here are ever read, so an export can project to
 * exactly these (dashboard/README.md has the commands).
 */

export interface ReviewDataInput {
    usersId?: unknown;
    crossCheckerId?: unknown;
    reviewerId?: unknown;
    classification?: unknown;
    crossCheckingClassification?: unknown;
    summary?: unknown;
    report?: unknown;
    visualEditor?: unknown;
}

export interface ReviewTaskInput {
    _id: unknown;
    data_hash?: unknown;
    nameSpace?: unknown;
    reportModel?: unknown;
    reviewTaskType?: unknown;
    /** The claim, source or verification request under review. */
    target?: unknown;
    createdAt?: unknown;
    updatedAt?: unknown;
    machine?: {
        value?: unknown;
        context?: { reviewData?: ReviewDataInput | null } | null;
    } | null;
}

/** A `histories` row whose `targetModel` is `ReviewTask` / `ClaimReviewTask`. */
export interface HistoryRowInput {
    _id?: unknown;
    targetId?: unknown;
    targetModel?: unknown;
    type?: unknown;
    user?: unknown;
    date?: unknown;
    createdAt?: unknown;
    details?: {
        after?: unknown;
        before?: unknown;
    } | null;
}

/** A `claimreviews` row; linked to its task by `data_hash`. */
export interface ClaimReviewInput {
    _id: unknown;
    data_hash?: unknown;
    date?: unknown;
    createdAt?: unknown;
    isPublished?: unknown;
    isHidden?: unknown;
    isDeleted?: unknown;
}

/** The task's target (a `claims`, `sources` or `verificationrequests` row). */
export interface TargetInput {
    _id: unknown;
    createdAt?: unknown;
    isDeleted?: unknown;
    isHidden?: unknown;
    nameSpace?: unknown;
}
