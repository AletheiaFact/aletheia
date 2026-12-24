import { Provider } from "@nestjs/common";
import { createDbServiceProvider } from "../database/db-service.provider";
import { MongoReviewTaskMetricsService } from "./mongo/review-task-metrics.service";
import { PostgresReviewTaskMetricsService } from "./postgres/review-task-metrics.service";
import type { ReviewTaskMetricsService } from "./shared/review-task-metrics.service";

export const reviewTaskMetricsServiceProvider: Provider =
    createDbServiceProvider<ReviewTaskMetricsService>(
        "ReviewTaskMetricsService",
        MongoReviewTaskMetricsService,
        PostgresReviewTaskMetricsService
    );
