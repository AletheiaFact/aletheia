import { Provider } from "@nestjs/common";
import type { IReviewTaskStageHistoryService } from "../interfaces/review-task-stage-history.service.interface";
import { MongoReviewTaskStageHistoryService } from "./mongo/review-task-stage-history.service";
import { PostgresReviewTaskStageHistoryService } from "./postgres/review-task-stage-history.service";
import { createDbServiceProvider } from "../database/db-service.provider";

export const reviewTaskStageHistoryServiceProvider: Provider =
    createDbServiceProvider<IReviewTaskStageHistoryService>(
        "ReviewTaskStageHistoryService",
        MongoReviewTaskStageHistoryService,
        PostgresReviewTaskStageHistoryService
    );
