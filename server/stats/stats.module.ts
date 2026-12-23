import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { StatsController } from "./stats.controller";
import { PersonalityModule } from "../personality/personality.module";
import { ClaimModule } from "../claim/claim.module";
import { ClaimReviewModule } from "../claim-review/claim-review.module";
import { StatsService } from "./stats.service";
import { reviewTaskMetricsServiceProvider } from "./review-task-metrics.provider";
import { MongoReviewTaskMetricsService } from "./mongo/review-task-metrics.service";
import { PostgresReviewTaskMetricsService } from "./postgres/review-task-metrics.service";
import dbConfig from "../config/db.config";
import { AbilityModule } from "../auth/ability/ability.module";
import { Claim, ClaimSchema } from "../claim/mongo/schemas/claim.schema";
import {
    ClaimReview,
    ClaimReviewSchema,
} from "../claim-review/mongo/schemas/claim-review.schema";
import {
    History,
    HistorySchema,
} from "../history/mongo/schemas/history.schema";
import {
    ReviewTask,
    ReviewTaskSchema,
} from "../review-task/mongo/schemas/review-task.schema";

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
        ...(dbConfig.type === "mongodb" ? [ReviewTaskMetricsModels] : []),
        AbilityModule,
    ],
    controllers: [StatsController],
    providers: [
        StatsService,
        reviewTaskMetricsServiceProvider,
        dbConfig.type === "postgres"
            ? PostgresReviewTaskMetricsService
            : MongoReviewTaskMetricsService,
    ],
    exports: [StatsService],
})
export class StatsModule {}
