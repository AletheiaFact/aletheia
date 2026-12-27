import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { StatsController } from "./stats.controller";
import { PersonalityModule } from "../personality/personality.module";
import { ClaimModule } from "../claim/claim.module";
import { ClaimReviewModule } from "../claim-review/claim-review.module";
import { StatsService } from "./stats.service";
import { ReviewTaskMetricsService } from "./review-task-metrics.service";
import { AbilityModule } from "../auth/ability/ability.module";
import { Claim, ClaimSchema } from "../claim/mongo/schemas/claim.schema";
import {
    ClaimReview,
    ClaimReviewSchema,
} from "../claim-review/schemas/claim-review.schema";
import { History, HistorySchema } from "../history/schema/history.schema";
import {
    ReviewTask,
    ReviewTaskSchema,
} from "../review-task/schemas/review-task.schema";

// Read-only models for ReviewTaskMetricsService. The services that own
// these collections are request-scoped, and injecting one would make the
// metrics service (and its cache) request-scoped too.
const ReviewTaskMetricsModels = MongooseModule.forFeature([
    { name: ReviewTask.name, schema: ReviewTaskSchema },
    { name: History.name, schema: HistorySchema },
    { name: ClaimReview.name, schema: ClaimReviewSchema },
    { name: Claim.name, schema: ClaimSchema },
]);

@Module({
    imports: [
        PersonalityModule.register(),
        ClaimModule.register(),
        ClaimReviewModule,
        ReviewTaskMetricsModels,
        AbilityModule,
    ],
    controllers: [StatsController],
    providers: [StatsService, ReviewTaskMetricsService],
    exports: [StatsService],
})
export class StatsModule {}
