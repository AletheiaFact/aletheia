/**
 * One-task-and-leave, defined like the 39% baseline in issue #2490: among
 * people who did at least one activity, the share who did exactly one.
 *
 * Someone who started yesterday has not left, so a person only enters the
 * rate after `graceDays` without a second activity, or as soon as they do a
 * second one. `pending` counts the ones still inside that window.
 */
export interface ParticipantActivity {
    /** ISO dates of each completed activity, in any order. */
    completedAt: string[];
}

export interface RetentionReport {
    started: number;
    returned: number;
    leftAfterOne: number;
    pending: number;
    neverStarted: number;
    /** null while nobody can be judged yet. */
    oneAndDoneRate: number | null;
}

export const ONE_AND_DONE_BASELINE = 0.39;
export const ONE_AND_DONE_TARGET = 0.3;
export const RETENTION_GRACE_DAYS = 14;

export function computeRetention(
    participants: ParticipantActivity[],
    now: Date,
    graceDays = RETENTION_GRACE_DAYS
): RetentionReport {
    const graceMs = graceDays * 24 * 60 * 60 * 1000;
    let returned = 0;
    let leftAfterOne = 0;
    let pending = 0;
    let neverStarted = 0;
    for (const { completedAt } of participants) {
        if (completedAt.length === 0) {
            neverStarted += 1;
        } else if (completedAt.length > 1) {
            returned += 1;
        } else if (
            now.getTime() - new Date(completedAt[0]).getTime() >=
            graceMs
        ) {
            leftAfterOne += 1;
        } else {
            pending += 1;
        }
    }
    const judged = returned + leftAfterOne;
    return {
        started: judged + pending,
        returned,
        leftAfterOne,
        pending,
        neverStarted,
        oneAndDoneRate: judged === 0 ? null : leftAfterOne / judged,
    };
}
