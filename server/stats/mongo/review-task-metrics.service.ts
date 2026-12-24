import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import {
    ClaimReviewInput,
    HistoryRowInput,
    ImpactReportInput,
    REVIEW_TASK_TARGET_MODELS,
    ReviewTaskInput,
    TargetInput,
} from "../../../lib/review-task-metrics";
import {
    ClaimReview,
    ClaimReviewDocument,
} from "../../claim-review/mongo/schemas/claim-review.schema";
import { Claim, ClaimDocument } from "../../claim/mongo/schemas/claim.schema";
import {
    History,
    HistoryDocument,
} from "../../history/mongo/schemas/history.schema";
import {
    ReviewTask,
    ReviewTaskDocument,
} from "../../review-task/mongo/schemas/review-task.schema";
import {
    ReviewTaskMetricsService,
    withoutReviewText,
} from "../shared/review-task-metrics.service";

// Exactly the fields lib/review-task-metrics/types.ts lists as read. A
// history row's `details.after` is a copy of the whole review form, so
// leaving the rest out is most of the saving.
const REVIEW_TASK_FIELDS = {
    data_hash: 1,
    nameSpace: 1,
    reportModel: 1,
    reviewTaskType: 1,
    target: 1,
    createdAt: 1,
    updatedAt: 1,
    "machine.value": 1,
    "machine.context.reviewData.usersId": 1,
    "machine.context.reviewData.crossCheckerId": 1,
    "machine.context.reviewData.reviewerId": 1,
    "machine.context.reviewData.classification": 1,
    "machine.context.reviewData.summary": 1,
    "machine.context.reviewData.report": 1,
    "machine.context.reviewData.visualEditor": 1,
} as const;

const HISTORY_FIELDS = {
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

const CLAIM_REVIEW_FIELDS = {
    data_hash: 1,
    date: 1,
    createdAt: 1,
    isPublished: 1,
    isHidden: 1,
    isDeleted: 1,
} as const;

const CLAIM_FIELDS = {
    nameSpace: 1,
    createdAt: 1,
    isHidden: 1,
    isDeleted: 1,
} as const;

@Injectable()
export class MongoReviewTaskMetricsService extends ReviewTaskMetricsService {
    constructor(
        @InjectModel(ReviewTask.name)
        private readonly reviewTaskModel: Model<ReviewTaskDocument>,
        @InjectModel(History.name)
        private readonly historyModel: Model<HistoryDocument>,
        @InjectModel(ClaimReview.name)
        private readonly claimReviewModel: Model<ClaimReviewDocument>,
        @InjectModel(Claim.name)
        private readonly claimModel: Model<ClaimDocument>
    ) {
        super();
    }

    /**
     * Aggregations rather than `find`: the query middleware of these schemas
     * does not run on them. On `find`, ClaimReview populates `report` for
     * every row and the soft-delete plugin hides deleted claims and reviews,
     * which the report counts.
     */
    protected async read(): Promise<ImpactReportInput> {
        const [reviewTasks, histories, claimReviews, claims] =
            await Promise.all([
                this.reviewTaskModel.aggregate<ReviewTaskInput>([
                    { $project: REVIEW_TASK_FIELDS },
                ]),
                this.historyModel.aggregate<HistoryRowInput>([
                    {
                        $match: {
                            targetModel: {
                                $in: [...REVIEW_TASK_TARGET_MODELS],
                            },
                        },
                    },
                    { $project: HISTORY_FIELDS },
                ]),
                this.claimReviewModel.aggregate<ClaimReviewInput>([
                    { $project: CLAIM_REVIEW_FIELDS },
                ]),
                this.claimModel.aggregate<TargetInput>([
                    { $project: CLAIM_FIELDS },
                ]),
            ]);
        return {
            reviewTasks: reviewTasks.map(withoutReviewText),
            histories,
            claimReviews,
            claims,
        };
    }
}
