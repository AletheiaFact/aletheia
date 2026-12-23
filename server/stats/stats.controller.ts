import { Controller, Get, Header, Inject } from "@nestjs/common";
import { StatsService } from "./stats.service";
import { ApiTags } from "@nestjs/swagger";
import { AdminOnly } from "../auth/decorators/auth.decorator";
import { ZodQuery } from "../common/validation";
import { selectMetrics } from "./shared/review-task-metrics.service";
import type { ReviewTaskMetricsService } from "./shared/review-task-metrics.service";
import { ReviewTaskMetricsQuerySchema } from "./dto/review-task-metrics.dto";
import type { ReviewTaskMetricsQueryDto } from "./dto/review-task-metrics.dto";

@Controller("api/stats")
export class StatsController {
    constructor(
        private statsService: StatsService,
        @Inject("ReviewTaskMetricsService")
        private reviewTaskMetricsService: ReviewTaskMetricsService
    ) {}

    @ApiTags("stats")
    @Get("home")
    getHomeStats() {
        return this.statsService.getHomeStats();
    }

    /**
     * Aggregates of every namespace, sliced inside the answer (`core`,
     * `ns.<slug>`). The route has no namespace prefix on purpose: the admin
     * check then runs against `main`, so a namespace's own admin cannot read
     * the other namespaces' numbers.
     */
    @ApiTags("stats")
    @AdminOnly({ allowM2M: true })
    @Header("Cache-Control", "private, no-cache")
    @Get("review-task-metrics")
    async getReviewTaskMetrics(
        @ZodQuery(ReviewTaskMetricsQuerySchema)
        query: ReviewTaskMetricsQueryDto
    ) {
        const report = await this.reviewTaskMetricsService.getMetrics(query);
        return selectMetrics(report, query);
    }
}
