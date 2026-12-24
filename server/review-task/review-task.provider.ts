import { Provider } from "@nestjs/common";
import type { IReviewTaskService } from "../interfaces/review-task.service.interface";
import { MongoReviewTaskService } from "./mongo/review-task.service";
import { PostgresReviewTaskService } from "./postgres/review-task.service";
import { createDbServiceProvider } from "../database/db-service.provider";

export const reviewTaskServiceProvider: Provider =
    createDbServiceProvider<IReviewTaskService>(
        "ReviewTaskService",
        MongoReviewTaskService,
        PostgresReviewTaskService
    );
