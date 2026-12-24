import { Module } from "@nestjs/common";
import {
    DailyReport,
    DailyReportSchema,
} from "./mongo/schemas/daily-report.schema";
import { MongooseModule } from "@nestjs/mongoose";
import { AbilityModule } from "../auth/ability/ability.module";
import { SummarizationCrawlerModule } from "../summarization/summarization-crawler.module";
import { ClaimReviewModule } from "../claim-review/claim-review.module";
import { NotificationModule } from "../notifications/notifications.module";
import { DailyReportController } from "./daily-report.controller";
import { ConfigModule } from "@nestjs/config";
import { SourceModule } from "../source/source.module";
import { dailyReportServiceProvider } from "./daily-report.provider";
import { MongoDailyReportService } from "./mongo/daily-report.service";
import { PostgresDailyReportService } from "./postgres/daily-report.service";
import dbConfig from "../config/db.config";

export const DailyReportModel = MongooseModule.forFeature([
    {
        name: DailyReport.name,
        schema: DailyReportSchema,
    },
]);

@Module({
    imports: [
        ...(dbConfig.type === "mongodb" ? [DailyReportModel] : []),
        ClaimReviewModule,
        SourceModule.register(),
        SummarizationCrawlerModule,
        AbilityModule,
        NotificationModule,
        ConfigModule,
    ],
    providers: [
        dailyReportServiceProvider,
        dbConfig.type === "postgres"
            ? PostgresDailyReportService
            : MongoDailyReportService,
    ],
    controllers: [DailyReportController],
    exports: ["DailyReportService"],
})
export class DailyReportModule {}
