import type { IReviewTaskService } from "../interfaces/review-task.service.interface";
import type { MongoReviewTaskService } from "./mongo/review-task.service";
import type { PostgresReviewTaskService } from "./postgres/review-task.service";
import type { ExactlyImplements } from "../interfaces/service-surface.type";

// Compile-time surface gate, enforced by yarn build-ts (see
// server/interfaces/service-surface.type.ts for the semantics).
export const _mongoExact: ExactlyImplements<
    MongoReviewTaskService,
    IReviewTaskService
> = true;
export const _pgExact: ExactlyImplements<
    PostgresReviewTaskService,
    IReviewTaskService
> = true;
