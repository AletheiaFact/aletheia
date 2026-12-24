import type { IReviewTaskStageHistoryService } from "../interfaces/review-task-stage-history.service.interface";
import type { MongoReviewTaskStageHistoryService } from "./mongo/review-task-stage-history.service";
import type { PostgresReviewTaskStageHistoryService } from "./postgres/review-task-stage-history.service";
import type { ExactlyImplements } from "../interfaces/service-surface.type";

// Compile-time surface gate, enforced by yarn build-ts (see
// server/interfaces/service-surface.type.ts for the semantics).
export const _mongoExact: ExactlyImplements<
    MongoReviewTaskStageHistoryService,
    IReviewTaskStageHistoryService
> = true;
export const _pgExact: ExactlyImplements<
    PostgresReviewTaskStageHistoryService,
    IReviewTaskStageHistoryService
> = true;
