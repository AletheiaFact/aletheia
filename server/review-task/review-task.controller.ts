import {
    BadRequestException,
    Body,
    Controller,
    Post,
    Param,
    Get,
    Put,
    Query,
    Req,
    Res,
    Header,
} from "@nestjs/common";
import { ReviewTaskService } from "./review-task.service";
import { CreateReviewTaskDTO } from "./dto/create-review-task.dto";
import { UpdateReviewTaskDTO } from "./dto/update-review-task.dto";
import { SaveDraftDTO } from "./dto/save-draft.dto";
import { CaptchaService } from "../captcha/captcha.service";
import { parse } from "url";
import type { Request, Response } from "express";
import { ViewService } from "../view/view.service";
import { GetTasksQuerySchema, GetTasksQueryDto } from "./dto/get-tasks.dto";
import { ZodParam, ZodQuery } from "../common/validation";
import { dataHash } from "../../lib/schemas";
import { ConfigService } from "@nestjs/config";
import { FeatureFlagService } from "../feature-flag/feature-flag.service";
import { SkipThrottle } from "@nestjs/throttler";
import { ApiTags } from "@nestjs/swagger";
import { NameSpaceEnum } from "../auth/name-space/schemas/name-space.schema";
import { Public } from "../auth/decorators/auth.decorator";
import type { BaseRequest } from "../types";
import { toVisibleReviewTask } from "./public-review-task";
import { ReviewTaskDocument } from "./schemas/review-task.schema";
import { UpdateWriteOpResult } from "mongoose";

@Controller(":namespace?")
export class ReviewTaskController {
    constructor(
        private reviewTaskService: ReviewTaskService,
        private captchaService: CaptchaService,
        private viewService: ViewService,
        private configService: ConfigService,
        private featureFlagService: FeatureFlagService
    ) {}

    @ApiTags("review-task")
    @Get("api/reviewtask")
    @Header("Cache-Control", "private, no-cache")
    public async getByMachineValue(
        @ZodQuery(GetTasksQuerySchema) getTasksDTO: GetTasksQueryDto
    ) {
        const {
            page = 0,
            pageSize = 10,
            order = 1,
            value,
            filterUser,
            reviewTaskType,
            nameSpace = NameSpaceEnum.Main,
            startDate,
            endDate,
        } = getTasksDTO;
        return Promise.all([
            this.reviewTaskService.listAll({
                page,
                pageSize,
                order,
                value,
                filterUser: filterUser ?? {
                    assigned: false,
                    crossChecked: false,
                    reviewed: false,
                },
                nameSpace,
                reviewTaskType,
                startDate,
                endDate,
            }),
            this.reviewTaskService.countReviewTasksNotDeleted(
                value,
                filterUser ?? {
                    assigned: false,
                    crossChecked: false,
                    reviewed: false,
                },
                nameSpace,
                reviewTaskType,
                startDate,
                endDate
            ),
        ]).then(([tasks, totalTasks]) => {
            const totalPages = Math.ceil(totalTasks / pageSize);

            return {
                tasks,
                totalTasks,
                totalPages,
                page,
                pageSize,
            };
        });
    }

    @ApiTags("review-task")
    @Get("api/reviewtask-methodology")
    @Header("Cache-Control", "private, no-cache")
    getClassificationMethodologySettings() {
        return {
            enabled:
                this.featureFlagService.isEnableClassificationMethodology(),
        };
    }

    @ApiTags("review-task")
    @Get("api/reviewtask/:id")
    @Header("Cache-Control", "private, no-cache")
    async getById(@Param("id") id: string, @Req() req: BaseRequest) {
        return toVisibleReviewTask(
            await this.reviewTaskService.getById(id),
            req
        );
    }

    @ApiTags("review-task")
    @Post("api/reviewtask")
    @Header("Cache-Control", "private, no-cache")
    async create(@Body() createReviewTask: CreateReviewTaskDTO): Promise<any> {
        if (createReviewTask.recaptcha) {
            const validateCaptcha = await this.captchaService.validate(
                createReviewTask.recaptcha
            );
            if (!validateCaptcha) {
                throw new BadRequestException("Error validating captcha");
            }
        }
        return this.reviewTaskService.create(createReviewTask);
    }

    @ApiTags("review-task")
    @Put("api/reviewtask/save-draft/:data_hash")
    @Header("Cache-Control", "private, no-cache")
    async saveDraft(
        @Param("data_hash") data_hash: string,
        @Body() saveDraftBody: SaveDraftDTO
    ) {
        return this.reviewTaskService.saveDraft(data_hash, saveDraftBody);
    }

    @ApiTags("review-task")
    @Put("api/reviewtask/:data_hash")
    @Header("Cache-Control", "private, no-cache")
    async autoSaveDraft(
        @Param("data_hash") data_hash: string,
        @Body() reviewTaskBody: UpdateReviewTaskDTO
    ) {
        return this.reviewTaskService.autoSaveDraft(data_hash, reviewTaskBody);
    }

    // TODO: remove hash from the url
    @Public()
    @ApiTags("review-task")
    @Get("api/reviewtask/hash/:data_hash")
    @Header("Cache-Control", "no-cache")
    async getByDataHash(
        @Param("data_hash") data_hash: string,
        @Req() req: BaseRequest,
        @Res({ passthrough: true }) res: Response
    ) {
        const reviewTask = await this.reviewTaskService.getReviewTaskByDataHash(
            data_hash
        );
        if (req.user) res.setHeader("Cache-Control", "private, no-cache");
        return toVisibleReviewTask(reviewTask, req);
    }

    /** Asked by the collaborative editor before it opens a document. */
    @ApiTags("review-task")
    // Every editor's question comes from the address of that server
    @SkipThrottle()
    @Get("api/reviewtask/edit-access/:data_hash")
    @Header("Cache-Control", "private, no-store")
    async getEditAccess(@ZodParam("data_hash", dataHash) data_hash: string) {
        await this.reviewTaskService.assertEditAccess(data_hash);
        return { allowed: true };
    }

    @ApiTags("review-task")
    @Get("api/reviewtask/editor-content/:data_hash")
    @Header("Cache-Control", "private, no-cache")
    async getEditorContentByDataHash(
        @Param("data_hash") data_hash: string,
        @Query() query: { reportModel: string; reviewTaskType: string },
        @Req() req: BaseRequest
    ) {
        const reviewTask = toVisibleReviewTask(
            await this.reviewTaskService.getReviewTaskByDataHash(data_hash),
            req
        );

        return this.reviewTaskService.getEditorContentObject(
            reviewTask?.machine?.context?.reviewData,
            query.reportModel,
            query.reviewTaskType
        );
    }

    @ApiTags("review-task")
    @Put("api/reviewtask/add-comment/:data_hash")
    @Header("Cache-Control", "private, no-cache")
    async addComment(
        @Param("data_hash") data_hash: string,
        @Body() body: { comment: any }
    ) {
        return this.reviewTaskService.addComment(data_hash, body.comment);
    }

    @ApiTags("review-task")
    @Put("api/reviewtask/delete-comment/:data_hash")
    @Header("Cache-Control", "private, no-cache")
    async deleteComment(
        @Param("data_hash") data_hash: string,
        @Body() body: { commentId: string }
    ) {
        return this.reviewTaskService.deleteComment(data_hash, body.commentId);
    }

    @ApiTags("pages")
    @Get("kanban")
    @Header("Cache-Control", "private, no-cache")
    public async kanbanList(@Req() req: Request, @Res() res: Response) {
        const parsedUrl = parse(req.url, true);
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

        const queryObject = Object.assign(parsedUrl.query, {
            sitekey: this.configService.get<string>("recaptcha_sitekey"),
            captcha: this.captchaService.getClientConfig(),
            enableCollaborativeEditor,
            enableEditorAnnotations,
            enableCopilotChatBot,
            enableReviewersUpdateReport,
            enableViewReportPreview,
            websocketUrl: this.configService.get<string>("websocketUrl"),
            nameSpace: req.params.namespace,
        });

        await this.viewService.render(req, res, "/kanban-page", queryObject);
    }
}
