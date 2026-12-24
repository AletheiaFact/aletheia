/** Backend-neutral surface of the stage-history service (foundation doc §4.1). */
export type IReviewTaskStageHistoryService = {
    /** Derives the task's stateHistory and stageDurations again. Never throws. */
    refresh(reviewTaskId: any): Promise<void>;
    /** Account deletion: forgets who made the transitions. */
    scrubUser(userId: any): Promise<void>;
};
