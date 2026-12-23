import { Provider } from "@nestjs/common";
import type { IDailyReportService } from "../interfaces/daily-report.service.interface";
import { MongoDailyReportService } from "./mongo/daily-report.service";
import { PostgresDailyReportService } from "./postgres/daily-report.service";
import { createDbServiceProvider } from "../database/db-service.provider";

export const dailyReportServiceProvider: Provider =
    createDbServiceProvider<IDailyReportService>(
        "DailyReportService",
        MongoDailyReportService,
        PostgresDailyReportService
    );
