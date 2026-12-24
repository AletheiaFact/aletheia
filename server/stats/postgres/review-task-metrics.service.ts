import { Injectable } from "@nestjs/common";
import type { ImpactReportInput } from "../../../lib/review-task-metrics";
import { NotImplementedError } from "../../database/errors";
import { ReviewTaskMetricsService } from "../shared/review-task-metrics.service";

// Not ported yet: fails loudly with a 501 (foundation doc §1.5) so the
// application can boot on Postgres while the ports land.
@Injectable()
export class PostgresReviewTaskMetricsService extends ReviewTaskMetricsService {
    protected read(): Promise<ImpactReportInput> {
        return Promise.reject(
            new NotImplementedError("postgres", "ReviewTaskMetricsService.read")
        );
    }
}
