import type { DailyReport } from "../daily-report/mongo/schemas/daily-report.schema";

/** Backend-neutral surface of the daily-report service (foundation doc §4.1). */
export type IDailyReportService = {
    create(dailyReportBody: DailyReport): Promise<any>;
    getLastDailyReportSent(query: Record<string, any>): Promise<any[]>;
    generateDailyReport(
        dailyReviews: any[],
        nameSpace?: string
    ): Promise<string>;
};
