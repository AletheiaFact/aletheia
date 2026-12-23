import { Injectable } from "@nestjs/common";
import type { IReviewTaskStageHistoryService } from "../../interfaces/review-task-stage-history.service.interface";
import { NotImplementedError } from "../../database/errors";

// Not ported yet: every method fails loudly with a 501 (foundation doc §1.5)
// so the application can boot on Postgres while the ports land.
@Injectable()
export class PostgresReviewTaskStageHistoryService
    implements IReviewTaskStageHistoryService
{
    refresh(..._args: any[]): Promise<void> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ReviewTaskStageHistoryService.refresh"
            )
        );
    }

    scrubUser(..._args: any[]): Promise<void> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ReviewTaskStageHistoryService.scrubUser"
            )
        );
    }
}
