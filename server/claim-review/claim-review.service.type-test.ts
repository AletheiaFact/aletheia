import type { IClaimReviewService } from "../interfaces/claim-review.service.interface";
import type { MongoClaimReviewService } from "./mongo/claim-review.service";
import type { PostgresClaimReviewService } from "./postgres/claim-review.service";
import type { ExactlyImplements } from "../interfaces/service-surface.type";

// Compile-time surface gate, enforced by yarn build-ts (see
// server/interfaces/service-surface.type.ts for the semantics).
export const _mongoExact: ExactlyImplements<
    MongoClaimReviewService,
    IClaimReviewService
> = true;
export const _pgExact: ExactlyImplements<
    PostgresClaimReviewService,
    IClaimReviewService
> = true;
