import {
    BadRequestException,
    Body,
    Controller,
    Get,
    Header,
    Logger,
    Inject,
    Optional,
    Param,
    Post,
    Query,
    Req,
    Res,
} from "@nestjs/common";
import type { ISourceService } from "../interfaces/source.service.interface";
import { ApiTags } from "@nestjs/swagger";
import type { BaseRequest } from "../types";
import { parse } from "url";
import { ViewService } from "../view/view.service";
import { ConfigService } from "@nestjs/config";
import type { Response } from "express";
import { Public } from "../auth/decorators/auth.decorator";
import { CreateSourceDTO } from "./dto/create-source.dto";
import { CaptchaService } from "../captcha/captcha.service";
import { UnleashService } from "nestjs-unleash";
import { TargetModel } from "../history/schema/history.schema";
import { HistoryService } from "../history/history.service";
import { toPublicReviewTask } from "../review-task/public-review-task";
import { varyBySession } from "../common/response-cache";
import { toVisibleReview } from "../claim-review/shared/review-visibility";
import { ReviewTaskService } from "../review-task/review-task.service";
import { ClaimReviewService } from "../claim-review/claim-review.service";
import { FeatureFlagService } from "../feature-flag/feature-flag.service";

@Controller(":namespace?")
export class SourceController {
    private readonly logger = new Logger("SourceController");
    constructor(
        @Inject("SourceService")
        private sourceService: ISourceService,
        private viewService: ViewService,
        private configService: ConfigService,
        private captchaService: CaptchaService,
        private claimReviewService: ClaimReviewService,
        private reviewTaskService: ReviewTaskService,
        private historyService: HistoryService,
        private featureFlagService: FeatureFlagService,
        @Optional() private readonly unleash: UnleashService
    ) {}

    @ApiTags("source")
    @Get("api/source/:id")
    async getById(@Param("id") sourceId: string) {
        return this.sourceService.getById(sourceId);
    }

    @Public()
    @ApiTags("source")
    @Get("api/source/target/:targetId")
    public async getSourcesByTargetId(
        @Param() params: { targetId: string },
        @Query() getSources: any
    ) {
        const { targetId } = params;
        const { page, order } = getSources;
        const pageSize = parseInt(getSources.pageSize, 10);
        const sources = await this.sourceService.getByTargetId(
            targetId,
            page,
            pageSize,
            order
        );
        const totalSources = sources.length;
        const totalPages = Math.ceil(totalSources / pageSize);
        this.logger.log(
            `Found ${totalSources} sources for targetId ${targetId}. Page ${page} of ${totalPages}`
        );
        return { sources, totalSources, totalPages, page, pageSize };
    }

    @ApiTags("source")
    @Post("api/source")
    async create(
        @Body() createSourceDTO: CreateSourceDTO,
        @Req() req: BaseRequest
    ) {
        const validateCaptcha = await this.captchaService.validate(
            createSourceDTO.recaptcha
        );
        if (!validateCaptcha) {
            throw new BadRequestException("Error validating captcha");
        }

        return this.sourceService.create({
            ...createSourceDTO,
            user: (req.user._id ?? createSourceDTO.user) as any,
        });
    }

    @ApiTags("pages")
    @Get("source/create")
    public async sourceCreatePage(
        @Req() req: BaseRequest,
        @Res() res: Response
    ) {
        const parsedUrl = parse(req.url, true);
        const queryObject = Object.assign(parsedUrl.query, {
            sitekey: this.configService.get<string>("recaptcha_sitekey"),
            captcha: this.captchaService.getClientConfig(),
            nameSpace: req.params.namespace,
        });

        await this.viewService.render(req, res, "/sources-create", queryObject);
    }

    @Public()
    @ApiTags("source")
    @Get("api/source")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    async listAll(@Query() query: any) {
        return Promise.all([
            this.sourceService.listAll(query),
            this.sourceService.count({ nameSpace: query.nameSpace }),
        ]).then(([sources, totalSources]) => {
            const totalPages = Math.ceil(totalSources / query.pageSize);

            this.logger.log(
                `Found ${totalSources} sources. Page ${query.page} of ${totalPages}`
            );

            return {
                sources,
                totalSources,
                totalPages,
                page: query.page,
                pageSize: query.pageSize,
            };
        });
    }

    @Public()
    @ApiTags("pages")
    @Get("source")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    public async sourcesPage(@Req() req: BaseRequest, @Res() res: Response) {
        const parsedUrl = parse(req.url, true);
        const queryObject = Object.assign(parsedUrl.query, {
            nameSpace: req.params.namespace,
        });

        await this.viewService.render(req, res, "/sources-page", queryObject);
    }

    @Public()
    @ApiTags("pages")
    @Get("source/:dataHash")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    public async sourceReviewPage(
        @Req() req: BaseRequest,
        @Res() res: Response
    ) {
        const source = await this.sourceService.getByDataHash(
            req.params.dataHash
        );

        const reviewTask =
            await this.reviewTaskService.getReviewTaskByDataHashWithUsernames(
                source.data_hash
            );
        const claimReview = toVisibleReview(
            await this.claimReviewService.getReviewByDataHash(source.data_hash),
            req
        );
        varyBySession(req, res);

        const enableCollaborativeEditor =
            this.featureFlagService.isEnableCollaborativeEditor();
        const enableCopilotChatBot =
            this.featureFlagService.isEnableCopilotChatBot();
        const enableEditorAnnotations =
            this.featureFlagService.isEnableEditorAnnotations();
        const enableReviewersUpdateReport =
            this.featureFlagService.isEnableReviewersUpdateReport();
        const enableViewReportPreview =
            this.featureFlagService.isEnableViewReportPreview();
        const hideDescriptions: Record<string, any> = {};

        hideDescriptions[TargetModel.Source] =
            await this.historyService.getDescriptionForHide(
                source,
                TargetModel.Claim
            );

        if (claimReview) {
            hideDescriptions[TargetModel.ClaimReview] =
                await this.historyService.getDescriptionForHide(
                    claimReview,
                    TargetModel.ClaimReview
                );
        }

        const parsedUrl = parse(req.url, true);

        const queryObject = Object.assign(parsedUrl.query, {
            source,
            reviewTask: req.user ? reviewTask : toPublicReviewTask(reviewTask),
            claimReview,
            sitekey: this.configService.get<string>("recaptcha_sitekey"),
            captcha: this.captchaService.getClientConfig(),
            hideDescriptions,
            enableCollaborativeEditor,
            enableEditorAnnotations,
            enableCopilotChatBot,
            enableReviewersUpdateReport,
            enableViewReportPreview,
            websocketUrl: this.configService.get<string>("websocketUrl"),
            nameSpace: req.params.namespace,
        });

        await this.viewService.render(req, res, "/source-review", queryObject);
    }
}
