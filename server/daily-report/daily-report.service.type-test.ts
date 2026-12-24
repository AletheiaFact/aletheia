import type { IDailyReportService } from "../interfaces/daily-report.service.interface";
import type { MongoDailyReportService } from "./mongo/daily-report.service";
import type { PostgresDailyReportService } from "./postgres/daily-report.service";
import type { ExactlyImplements } from "../interfaces/service-surface.type";

// Compile-time surface gate, enforced by yarn build-ts (see
// server/interfaces/service-surface.type.ts for the semantics).
export const _mongoExact: ExactlyImplements<
    MongoDailyReportService,
    IDailyReportService
> = true;
export const _pgExact: ExactlyImplements<
    PostgresDailyReportService,
    IDailyReportService
> = true;
