import { Provider } from "@nestjs/common";
import type { IReviewTaskQueueService } from "../interfaces/review-task-queue.service.interface";
import { MongoReviewTaskQueueService } from "./mongo/review-task-queue.service";
import { PostgresReviewTaskQueueService } from "./postgres/review-task-queue.service";
import { createDbServiceProvider } from "../database/db-service.provider";

export const reviewTaskQueueServiceProvider: Provider =
    createDbServiceProvider<IReviewTaskQueueService>(
        "ReviewTaskQueueService",
        MongoReviewTaskQueueService,
        PostgresReviewTaskQueueService
    );
