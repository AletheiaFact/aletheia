import type { IReviewTaskQueueService } from "../interfaces/review-task-queue.service.interface";
import type { MongoReviewTaskQueueService } from "./mongo/review-task-queue.service";
import type { PostgresReviewTaskQueueService } from "./postgres/review-task-queue.service";
import type { ExactlyImplements } from "../interfaces/service-surface.type";

// Compile-time surface gate, enforced by yarn build-ts (see
// server/interfaces/service-surface.type.ts for the semantics).
export const _mongoExact: ExactlyImplements<
    MongoReviewTaskQueueService,
    IReviewTaskQueueService
> = true;
export const _pgExact: ExactlyImplements<
    PostgresReviewTaskQueueService,
    IReviewTaskQueueService
> = true;
