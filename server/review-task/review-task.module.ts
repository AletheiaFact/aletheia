import { Module, forwardRef } from "@nestjs/common";
import { ReviewTask, ReviewTaskSchema } from "./schemas/review-task.schema";
import { ReviewTaskService } from "./review-task.service";
import { ReviewTaskEffectsService } from "./review-task-effects.service";
import { ReviewTaskQueueService } from "./review-task-queue.service";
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
import { UsersModule } from "../users/users.module";

export const ReviewTaskModel = MongooseModule.forFeature([
    {
        name: ReviewTask.name,
        schema: ReviewTaskSchema,
    },
]);

@Module({
    imports: [
        ReviewTaskModel,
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
        UsersModule,
    ],
    providers: [
        ReviewTaskService,
        ReviewTaskEffectsService,
        ReviewTaskQueueService,
    ],
    exports: [ReviewTaskService, ReviewTaskQueueService],
    controllers: [ReviewTaskController],
})
export class ReviewTaskModule {}
