import { Injectable, Logger } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import {
    deriveStageHistory,
    REVIEW_TASK_TARGET_MODELS,
    STAGE_HISTORY_ROW_PROJECTION,
    stageHistoryUpdate,
} from "../../../lib/review-task-metrics";
import type { IReviewTaskStageHistoryService } from "../../interfaces/review-task-stage-history.service.interface";
import {
    History,
    HistoryDocument,
} from "../../history/mongo/schemas/history.schema";
import { ReviewTask, ReviewTaskDocument } from "./schemas/review-task.schema";

/**
 * The only writer of a review task's `stateHistory` and `stageDurations`
 * (#2492). Both are derived from the task's `histories` rows by
 * deriveStageHistory, the function the backfill migration uses, so the stored
 * value is what the rows say and nothing here decides what a transition is.
 */
@Injectable()
export class MongoReviewTaskStageHistoryService
    implements IReviewTaskStageHistoryService
{
    private readonly logger = new Logger(
        MongoReviewTaskStageHistoryService.name
    );

    constructor(
        @InjectModel(ReviewTask.name)
        private ReviewTaskModel: Model<ReviewTaskDocument>,
        @InjectModel(History.name)
        private HistoryModel: Model<HistoryDocument>
    ) {}

    /**
     * Derives both fields again from every history row of the task. Called
     * after each row is written (ReviewTaskEffectsService.recordHistory).
     *
     * Deriving from all the rows, instead of appending the last one, keeps
     * one definition of a transition, and a write that was missed is made up
     * by the next. Two saves of one task can run this at the same time; the
     * update's filter (stageHistoryUpdate) keeps the one that read more rows.
     *
     * Never throws: a transition must not fail, or lose its state event,
     * over a derived field.
     */
    async refresh(reviewTaskId: Types.ObjectId | string): Promise<void> {
        try {
            // `targetId` is not cast by the History schema: a string id
            // would match no row
            const taskId = new Types.ObjectId(String(reviewTaskId));
            const [task, rows] = await Promise.all([
                this.ReviewTaskModel.findById(taskId, { createdAt: 1 }).lean(),
                this.HistoryModel.find(
                    {
                        targetId: taskId,
                        targetModel: { $in: [...REVIEW_TASK_TARGET_MODELS] },
                    },
                    STAGE_HISTORY_ROW_PROJECTION
                ).lean(),
            ]);
            if (!task) {
                return;
            }
            const { stageHistory, timeline } = deriveStageHistory(task, rows);
            if (timeline.rejected.length > 0) {
                // Most likely a workflow state missing from KNOWN_STATES
                this.logger.warn(
                    `[ReviewTask] ${timeline.rejected.length} history row(s) of ` +
                        `task ${task._id} are not in its stateHistory: ` +
                        timeline.rejected.map((row) => row.reason).join(", ")
                );
            }
            if (!stageHistory) {
                return;
            }
            const { filter, update } = stageHistoryUpdate(
                stageHistory,
                (id) => new Types.ObjectId(id)
            );
            // Through the driver: the stored bytes are then the migration's
            // (mongoose reorders the keys it casts), and `updatedAt` stays,
            // because derived data is not an edit of the task
            await this.ReviewTaskModel.collection.updateOne(
                { _id: task._id, ...filter },
                update
            );
        } catch (error) {
            this.logger.error(
                `[ReviewTask] stateHistory of task ${reviewTaskId} not refreshed: ${error}`
            );
        }
    }

    /**
     * Account deletion: forgets who made the transitions, as
     * HistoryService.scrubUserReferences does for the rows they are copied
     * from (a row without a user gives no user and no role).
     */
    async scrubUser(userId: Types.ObjectId | string): Promise<void> {
        const byUserId = new Types.ObjectId(userId);
        await this.ReviewTaskModel.updateMany(
            { "stateHistory.byUserId": byUserId },
            {
                $set: {
                    "stateHistory.$[entry].byUserId": null,
                    "stateHistory.$[entry].byRole": null,
                },
            },
            {
                arrayFilters: [{ "entry.byUserId": byUserId }],
                timestamps: false,
            }
        );
    }
}
