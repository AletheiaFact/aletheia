import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { History, HistorySchema } from "../history/schema/history.schema";
import { ReviewTaskStageHistoryService } from "./review-task-stage-history.service";
import { ReviewTask, ReviewTaskSchema } from "./schemas/review-task.schema";

/**
 * Apart from ReviewTaskModule, and with nothing but the two models, because
 * UsersModule needs it on account deletion and ReviewTaskModule already
 * reaches UsersModule through CommentModule.
 */
@Module({
    imports: [
        MongooseModule.forFeature([
            { name: ReviewTask.name, schema: ReviewTaskSchema },
            { name: History.name, schema: HistorySchema },
        ]),
    ],
    providers: [ReviewTaskStageHistoryService],
    exports: [ReviewTaskStageHistoryService],
})
export class ReviewTaskStageHistoryModule {}
