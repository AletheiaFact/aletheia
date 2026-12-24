import {
    Injectable,
    InternalServerErrorException,
    Scope,
    Logger,
} from "@nestjs/common";
import { Model } from "mongoose";
import {
    DailyReport,
    DailyReportDocument,
} from "./schemas/daily-report.schema";
import { InjectModel } from "@nestjs/mongoose";
import { SummarizationCrawlerService } from "../../summarization/summarization-crawler.service";
import type { IDailyReportService } from "../../interfaces/daily-report.service.interface";

@Injectable({ scope: Scope.REQUEST })
export class MongoDailyReportService implements IDailyReportService {
    private readonly logger = new Logger("SummarizationLogger");
    constructor(
        @InjectModel(DailyReport.name)
        private DailyReportModel: Model<DailyReportDocument>,
        private summarizationCrawlerService: SummarizationCrawlerService
    ) {}

    async create(dailyReportBody: DailyReport): Promise<DailyReport> {
        return new this.DailyReportModel(dailyReportBody).save();
    }

    async getLastDailyReportSent(
        query: Record<string, any>
    ): Promise<DailyReport[]> {
        return await this.DailyReportModel.find(query)
            .sort({ date: -1 })
            .limit(1);
    }

    async generateDailyReport(
        dailyReviews: any[],
        nameSpace: string = ""
    ): Promise<string> {
        try {
            const summarizedReviews =
                await this.summarizationCrawlerService.getSummarizedReviews(
                    dailyReviews
                );

            return this.summarizationCrawlerService.generateHTMLReport(
                summarizedReviews,
                nameSpace
            );
        } catch (error) {
            this.logger.error("Error generating daily report:", error);
            throw new InternalServerErrorException(
                "Failed to generate daily report"
            );
        }
    }
}
