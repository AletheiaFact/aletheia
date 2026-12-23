/**
 * INST-2 (#2492): the two fields a review task stores so that its timeline
 * does not have to be rebuilt from `histories` again: `stateHistory[]` and
 * `stageDurations`.
 *
 * Both are a function of the task's history rows and of nothing else. The
 * server derives them again after each row it writes
 * (ReviewTaskStageHistoryService) and the backfill migration derives them for
 * the tasks that existed before. Both call deriveStageHistory and send
 * stageHistoryUpdate, so a stored value is always what reconstructTimeline
 * says about the rows, in the same bytes.
 */
import { computeStageDurations, StageDurations } from "./durations";
import { toIdString } from "./normalize";
import {
    ActorRole,
    reconstructTimeline,
    StateHistoryEntry,
    TimelineResult,
} from "./timeline";
import type { HistoryRowInput, ReviewTaskInput } from "./types";

export interface StoredStateHistoryEntry {
    /** null on the first entry: the task was created in `to`. */
    from: string | null;
    to: string;
    at: Date;
    /** null when unknown, anonymised, or a machine-to-machine client. */
    byUserId: string | null;
    /**
     * The actor's part in the task when the row was written (assignee,
     * cross-checker, reviewer...), read from the row. Not the platform role:
     * that is not recorded at the time of a transition.
     */
    byRole: ActorRole | null;
    /**
     * The `histories` row behind the entry. null when the task has no
     * creation row and its first state is read from the `before` of its
     * first row, at the task's own creation time.
     */
    historyId: string | null;
    /** A step is missing between the previous row and this one. */
    chainGap: boolean;
}

export interface StageHistory {
    stateHistory: StoredStateHistoryEntry[];
    stageDurations: StageDurations;
}

export interface StageHistoryDerivation {
    /** null when no row gives a state: the fields stay unset. */
    stageHistory: StageHistory | null;
    timeline: TimelineResult;
}

/**
 * The fields of a `histories` row the derivation reads. A full row carries
 * the whole report (20 kB on average); these are under 1 kB.
 */
export const STAGE_HISTORY_ROW_PROJECTION = {
    targetId: 1,
    targetModel: 1,
    type: 1,
    user: 1,
    date: 1,
    createdAt: 1,
    "details.after.value": 1,
    "details.after.usersId": 1,
    "details.after.crossCheckerId": 1,
    "details.after.reviewerId": 1,
    "details.before.value": 1,
    "details.before.usersId": 1,
} as const;

const toStored = (entry: StateHistoryEntry): StoredStateHistoryEntry => ({
    from: entry.from,
    to: entry.to,
    at: new Date(entry.atMs),
    byUserId: toIdString(entry.byUserId),
    byRole: entry.byRole,
    historyId: entry.historyId,
    chainGap: entry.chainGap,
});

export function deriveStageHistory(
    task: ReviewTaskInput,
    historyRows: HistoryRowInput[]
): StageHistoryDerivation {
    const timeline = reconstructTimeline(task, historyRows);
    if (timeline.stateHistory.length === 0) {
        return { stageHistory: null, timeline };
    }
    return {
        stageHistory: {
            stateHistory: timeline.stateHistory.map(toStored),
            stageDurations: computeStageDurations(timeline.stateHistory),
        },
        timeline,
    };
}

/**
 * The MongoDB update that stores a derivation, to combine with the task's
 * `_id`. `toObjectId` is the driver's ObjectId constructor (the server and
 * the migration run different driver versions).
 *
 * The filter keeps a longer stored history. Rows are only added, so of two
 * derivations of one task the one with fewer entries read fewer rows: it is
 * the stale one, whichever is written last.
 */
export function stageHistoryUpdate<Id>(
    { stateHistory, stageDurations }: StageHistory,
    toObjectId: (hex: string) => Id
) {
    const id = (hex: string | null) => (hex === null ? null : toObjectId(hex));
    return {
        filter: {
            [`stateHistory.${stateHistory.length}`]: { $exists: false },
        },
        update: {
            $set: {
                stateHistory: stateHistory.map((entry) => ({
                    ...entry,
                    byUserId: id(entry.byUserId),
                    historyId: id(entry.historyId),
                })),
                stageDurations,
            },
        },
    };
}
