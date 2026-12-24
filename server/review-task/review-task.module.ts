import { Module, forwardRef } from "@nestjs/common";
import {
    ReviewTask,
    ReviewTaskSchema,
} from "./mongo/schemas/review-task.schema";
import { ReviewTaskEffectsService } from "./review-task-effects.service";
import { ReviewTaskStageHistoryModule } from "./review-task-stage-history.module";
import { MongooseModule } from "@nestjs/mongoose";
import { ReviewTaskController } from "./review-task.controller";
import { ClaimReviewModule } from "../claim-review/claim-review.module";
import { ReportModule } from "../report/report.module";
import { CaptchaModule } from "../captcha/captcha.module";
import { ViewModule } from "../view/view.module";
import { HistoryModule } from "../history/history.module";
import { StateEventModule } from "../state-event/state-event.module";
import { SentenceModule } from "../claim/types/sentence/sentence.module";
import { ConfigModule } from "@nestjs/config";
import { ImageModule } from "../claim/types/image/image.module";
import { EditorParseModule } from "../editor-parse/editor-parse.module";
import { CommentModule } from "./comment/comment.module";
import { FeatureFlagModule } from "../feature-flag/feature-flag.module";
import { GroupModule } from "../group/group.module";
import { reviewTaskServiceProvider } from "./review-task.provider";
import { MongoReviewTaskService } from "./mongo/review-task.service";
import { PostgresReviewTaskService } from "./postgres/review-task.service";
import dbConfig from "../config/db.config";
import { reviewTaskQueueServiceProvider } from "./review-task-queue.provider";
import { MongoReviewTaskQueueService } from "./mongo/review-task-queue.service";
import { PostgresReviewTaskQueueService } from "./postgres/review-task-queue.service";

export const ReviewTaskModel = MongooseModule.forFeature([
    {
        name: ReviewTask.name,
        schema: ReviewTaskSchema,
    },
]);

@Module({
    imports: [
        ...(dbConfig.type === "mongodb" ? [ReviewTaskModel] : []),
        forwardRef(() => ClaimReviewModule),
        forwardRef(() => ReportModule),
        HistoryModule,
        ReviewTaskStageHistoryModule,
        StateEventModule,
        CaptchaModule,
        ViewModule,
        forwardRef(() => SentenceModule),
        ConfigModule,
        ImageModule,
        EditorParseModule,
        CommentModule,
        FeatureFlagModule,
        GroupModule.register(),
    ],
    providers: [
        reviewTaskServiceProvider,
        dbConfig.type === "postgres"
            ? PostgresReviewTaskService
            : MongoReviewTaskService,
        ReviewTaskEffectsService,
        reviewTaskQueueServiceProvider,
        dbConfig.type === "postgres"
            ? PostgresReviewTaskQueueService
            : MongoReviewTaskQueueService,
    ],
    exports: ["ReviewTaskService", "ReviewTaskQueueService"],
    controllers: [ReviewTaskController],
})
export class ReviewTaskModule {}
