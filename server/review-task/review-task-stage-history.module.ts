import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import dbConfig from "../config/db.config";
import {
    History,
    HistorySchema,
} from "../history/mongo/schemas/history.schema";
import { MongoReviewTaskStageHistoryService } from "./mongo/review-task-stage-history.service";
import {
    ReviewTask,
    ReviewTaskSchema,
} from "./mongo/schemas/review-task.schema";
import { PostgresReviewTaskStageHistoryService } from "./postgres/review-task-stage-history.service";
import { reviewTaskStageHistoryServiceProvider } from "./review-task-stage-history.provider";

const StageHistoryModels = MongooseModule.forFeature([
    { name: ReviewTask.name, schema: ReviewTaskSchema },
    { name: History.name, schema: HistorySchema },
]);

/**
 * Apart from ReviewTaskModule, and with nothing but the two models, because
 * UsersModule needs it on account deletion and ReviewTaskModule already
 * reaches UsersModule through CommentModule.
 */
@Module({
    imports: [...(dbConfig.type === "mongodb" ? [StageHistoryModels] : [])],
    providers: [
        reviewTaskStageHistoryServiceProvider,
        dbConfig.type === "postgres"
            ? PostgresReviewTaskStageHistoryService
            : MongoReviewTaskStageHistoryService,
    ],
    exports: ["ReviewTaskStageHistoryService"],
})
export class ReviewTaskStageHistoryModule {}
