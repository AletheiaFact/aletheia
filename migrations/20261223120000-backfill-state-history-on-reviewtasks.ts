import { AnyBulkWriteOperation, Db, Document, ObjectId } from "mongodb";
import {
    deriveStageHistory,
    STAGE_HISTORY_ROW_PROJECTION,
    stageHistoryUpdate,
} from "../lib/review-task-metrics/stage-history";
import { REVIEW_TASK_TARGET_MODELS } from "../lib/review-task-metrics/timeline";

/**
 * Review tasks now store `stateHistory[]` (each state change: from, to, at,
 * by whom) and `stageDurations` (time per state), so time-per-stage is a
 * field instead of a rebuild from `histories` (#2492). The server writes
 * both after each history row (ReviewTaskStageHistoryService); this fills
 * them for the tasks that exist, with the same function, deriveStageHistory.
 *
 * - A task without a usable history row keeps both fields unset.
 * - Where a step is missing between two rows the entry is stored as the row
 *   says, with `chainGap: true`; no transition is made up.
 * - Nothing else is written: no other field, and not `updatedAt`.
 * - Running it again changes nothing. It can run while the app is up: a
 *   task whose stored history is already longer (a transition landed after
 *   its rows were read here) is left alone.
 *
 * It first indexes `histories.targetId`. The app reads a task's rows by it
 * on every transition, and the history page already did, by collection scan.
 */
const INDEX_KEY = { targetId: 1 } as const;
const INDEX_NAME = "targetId_1";
// An index on the same key under another name (e.g. one created by hand)
const INDEX_OPTIONS_CONFLICT = 85;

// Tasks per round trip. A task has 7 rows on average (60 at most) and a
// projected row is under 1 kB.
const BATCH_SIZE = 200;

export async function up(db: Db) {
    const histories = db.collection("histories");
    const reviewTasks = db.collection("reviewtasks");

    try {
        // A no-op when this exact index already exists
        await histories.createIndex(INDEX_KEY, { name: INDEX_NAME });
    } catch (error) {
        if (error?.code !== INDEX_OPTIONS_CONFLICT) {
            throw error;
        }
    }

    const counts = { written: 0, unchanged: 0, noHistory: 0, chainGaps: 0 };
    let lastId: ObjectId | null = null;
    for (;;) {
        const tasks: Document[] = await reviewTasks
            .find(lastId ? { _id: { $gt: lastId } } : {})
            .project({ createdAt: 1 })
            .sort({ _id: 1 })
            .limit(BATCH_SIZE)
            .toArray();
        if (tasks.length === 0) {
            break;
        }
        lastId = tasks[tasks.length - 1]._id;

        const rowsByTask = new Map<string, Document[]>();
        const rows = histories
            .find({
                targetId: { $in: tasks.map((task) => task._id) },
                targetModel: { $in: [...REVIEW_TASK_TARGET_MODELS] },
            })
            .project(STAGE_HISTORY_ROW_PROJECTION);
        for await (const row of rows) {
            const taskId = String(row.targetId);
            if (!rowsByTask.has(taskId)) {
                rowsByTask.set(taskId, []);
            }
            rowsByTask.get(taskId)!.push(row);
        }

        const writes: AnyBulkWriteOperation[] = [];
        for (const task of tasks) {
            const { stageHistory, timeline } = deriveStageHistory(
                { _id: task._id, createdAt: task.createdAt },
                rowsByTask.get(String(task._id)) ?? []
            );
            if (!stageHistory) {
                counts.noHistory++;
                continue;
            }
            if (timeline.flags.includes("chainGap")) {
                counts.chainGaps++;
            }
            const { filter, update } = stageHistoryUpdate(
                stageHistory,
                (id) => new ObjectId(id)
            );
            writes.push({
                updateOne: { filter: { _id: task._id, ...filter }, update },
            });
        }
        if (writes.length > 0) {
            const result = await reviewTasks.bulkWrite(writes, {
                ordered: false,
            });
            counts.written += result.modifiedCount;
            counts.unchanged += writes.length - result.modifiedCount;
        }
    }

    console.log(
        `  - reviewtasks: stateHistory and stageDurations written on ` +
            `${counts.written} task(s), unchanged on ${counts.unchanged}; ` +
            `${counts.noHistory} without history left unset; ` +
            `${counts.chainGaps} with a missing step (chainGap)`
    );
}

export async function down(db: Db) {
    const result = await db.collection("reviewtasks").updateMany(
        {
            $or: [
                { stateHistory: { $exists: true } },
                { stageDurations: { $exists: true } },
            ],
        },
        { $unset: { stateHistory: "", stageDurations: "" } }
    );
    // The index stays: the app reads `histories` by target either way.
    console.log(
        `  - reviewtasks: stateHistory and stageDurations removed from ` +
            `${result.modifiedCount} task(s)`
    );
}
