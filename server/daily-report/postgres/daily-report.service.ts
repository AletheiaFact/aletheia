import { Injectable } from "@nestjs/common";
import type { IDailyReportService } from "../../interfaces/daily-report.service.interface";
import { NotImplementedError } from "../../database/errors";

// Not ported yet: every method fails loudly with a 501 (foundation doc §1.5)
// so the application can boot on Postgres while the ports land.
@Injectable()
export class PostgresDailyReportService implements IDailyReportService {
    create(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "DailyReportService.create")
        );
    }

    getLastDailyReportSent(..._args: any[]): Promise<any[]> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "DailyReportService.getLastDailyReportSent"
            )
        );
    }

    generateDailyReport(..._args: any[]): Promise<string> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "DailyReportService.generateDailyReport"
            )
        );
    }
}
