import {
    Controller,
    Inject,
    NotFoundException,
    Param,
    Post,
} from "@nestjs/common";
import { AdminOnly } from "../auth/decorators/auth.decorator";
import { NotificationService } from "../notifications/notifications.service";
import type { ISourceService } from "../interfaces/source.service.interface";
import { SourceProps } from "../source/dto/create-source.dto";
import type { IDailyReportService } from "../interfaces/daily-report.service.interface";
import type { IClaimReviewService } from "../interfaces/claim-review.service.interface";

interface DailyReportQuery {
    date?: object;
    isHidden?: boolean;
    isDeleted?: boolean;
    nameSpace: string;
    props?: SourceProps;
    [key: string]: any;
}

@Controller()
export class DailyReportController {
    constructor(
        @Inject("DailyReportService")
        private readonly dailyReportService: IDailyReportService,
        @Inject("ClaimReviewService")
        private claimReviewService: IClaimReviewService,
        private notificationService: NotificationService,
        @Inject("SourceService")
        private sourceService: ISourceService
    ) {}

    @AdminOnly()
    @Post("api/daily-report/topic/:topic/send/:nameSpace")
    async sendDailyReport(
        @Param("topic") topic: string,
        @Param("nameSpace") nameSpace: string
    ) {
        const claimReviewsQuery: DailyReportQuery = {
            isHidden: false,
            isDeleted: false,
            nameSpace,
        };
        const sourceReviewsQuery: DailyReportQuery = { nameSpace };

        const [lastDailyReportSent] =
            await this.dailyReportService.getLastDailyReportSent({ nameSpace });

        if (lastDailyReportSent) {
            claimReviewsQuery.date = { $gt: lastDailyReportSent?.date };
            sourceReviewsQuery["props.date"] = {
                $gt: lastDailyReportSent?.date,
            };
        }

        const dailyReviews = (
            await Promise.all([
                this.claimReviewService.listDailyClaimReviews(
                    claimReviewsQuery
                ),
                this.sourceService.listAllDailySourceReviews(
                    sourceReviewsQuery
                ),
            ])
        ).reduce<any[]>((acc, current) => [...acc, ...current], []);

        if (dailyReviews.length > 0) {
            const reports = dailyReviews.map((review: any) =>
                review?.report?._id ? review.report._id : review._id
            );

            await this.dailyReportService.create({
                reports,
                nameSpace,
                date: new Date(),
            });
        }

        const dailyReport = await this.dailyReportService.generateDailyReport(
            dailyReviews,
            nameSpace
        );

        void this.notificationService.sendDailyReviewsEmail(topic, dailyReport);

        if (dailyReviews.length < 1) {
            throw new NotFoundException("No daily reports today");
        }

        return dailyReviews;
    }
}
