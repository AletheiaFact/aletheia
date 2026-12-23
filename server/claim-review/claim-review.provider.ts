import { Provider } from "@nestjs/common";
import type { IClaimReviewService } from "../interfaces/claim-review.service.interface";
import { MongoClaimReviewService } from "./mongo/claim-review.service";
import { PostgresClaimReviewService } from "./postgres/claim-review.service";
import { createDbServiceProvider } from "../database/db-service.provider";

export const claimReviewServiceProvider: Provider =
    createDbServiceProvider<IClaimReviewService>(
        "ClaimReviewService",
        MongoClaimReviewService,
        PostgresClaimReviewService
    );
