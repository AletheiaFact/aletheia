import {
    BadRequestException,
    Controller,
    Get,
    Logger,
    Post,
    Put,
    Redirect,
    Req,
    Res,
    Header,
    Inject,
    NotFoundException,
} from "@nestjs/common";
import { ClaimReviewService } from "../claim-review/claim-review.service";
import type { IClaimService } from "../interfaces/claim.service.interface";
import { ConfigService } from "@nestjs/config";
import type { Request, Response } from "express";
import { SkipThrottle } from "@nestjs/throttler";
import { parse } from "url";
import { ViewService } from "../view/view.service";
import { entityId } from "../../lib/schemas";
import {
    ClaimCreatePageQuerySchema,
    CreateClaimSchema,
    CreateDebateClaimSchema,
    CreateImageClaimSchema,
    CreateUnattributedClaimSchema,
    GetClaimQuerySchema,
    ListClaimsQuerySchema,
    UpdateClaimSchema,
    UpdateDebateSchema,
    UpdateHiddenStatusSchema,
} from "./dto/claim.dto";
import type {
    ClaimCreatePageQueryDto,
    CreateClaimDto,
    CreateDebateClaimDto,
    CreateImageClaimDto,
    CreateUnattributedClaimDto,
    GetClaimQueryDto,
    ListClaimsQueryDto,
    UpdateClaimDto,
    UpdateDebateDto,
    UpdateHiddenStatusDto,
} from "./dto/claim.dto";
import { ZodBody, ZodParam, ZodQuery } from "../common/validation";
import { CaptchaService } from "../captcha/captcha.service";
import { toVisibleReviewTask } from "../review-task/public-review-task";
import { varyBySession } from "../common/response-cache";
import {
    toVisiblePersonalities,
    withVisiblePersonalities,
} from "../personality/visible-personalities";
import {
    toVisibleContent,
    toVisibleReview,
} from "../claim-review/shared/review-visibility";
import { isNameSpaceAdmin } from "../auth/viewer";
import { ReviewTaskService } from "../review-task/review-task.service";
import { TargetModel } from "../history/schema/history.schema";
import type { ISentenceService } from "../interfaces/sentence.service.interface";
import type { BaseRequest } from "../types";
import slugify from "slugify";
import type { IImage, ISentence } from "../interfaces/claim-content.interface";
import type { IImageService } from "../interfaces/image.service.interface";
import { Public, AdminOnly } from "../auth/decorators/auth.decorator";
import type { IPersonalityService } from "../interfaces/personality.service.interface";
import { DebateService } from "./types/debate/debate.service";
import { EditorService } from "../editor/editor.service";
import { ParserService } from "./parser/parser.service";
import { Roles } from "../auth/ability/ability.factory";
import { ApiTags } from "@nestjs/swagger";
import { HistoryService } from "../history/history.service";
import { NameSpaceEnum } from "../auth/name-space/schemas/name-space.schema";
import type { IClaimRevisionService } from "../interfaces/claim-revision.service.interface";
import { FeatureFlagService } from "../feature-flag/feature-flag.service";
import type { IGroupService } from "../interfaces/group.service.interface";
import { GetByDataHashDto } from "../claim/dto/get-by-datahash.dto";

@Controller(":namespace?")
export class ClaimController {
    private readonly logger = new Logger("ClaimController");
    constructor(
        private claimReviewService: ClaimReviewService,
        private reviewTaskService: ReviewTaskService,
        @Inject("PersonalityService")
        private readonly personalityService: IPersonalityService,
        @Inject("ClaimService") private claimService: IClaimService,
        @Inject("SentenceService") private sentenceService: ISentenceService,
        private configService: ConfigService,
        private viewService: ViewService,
        private captchaService: CaptchaService,
        @Inject("ImageService")
        private imageService: IImageService,
        private debateService: DebateService,
        private editorService: EditorService,
        private parserService: ParserService,
        private historyService: HistoryService,
        @Inject("ClaimRevisionService")
        private claimRevisionService: IClaimRevisionService,
        private featureFlagService: FeatureFlagService,
        @Inject("GroupService") private groupService: IGroupService
    ) {}

    _verifyInputsQuery(query: ListClaimsQueryDto, req: BaseRequest) {
        const inputs: any = {
            // The list of hidden claims is for the admins of the name space
            isHidden: query.isHidden && isNameSpaceAdmin(req, query.nameSpace),
        };
        if (query.nameSpace) {
            inputs.nameSpace = query.nameSpace;
        }
        if (query.personality && !inputs.isHidden) {
            inputs.personalities = query.personality;
        }

        return inputs;
    }

    @Public()
    @ApiTags("claim")
    @Get("api/claim")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    async listAll(
        @ZodQuery(ListClaimsQuerySchema) getClaimsDTO: ListClaimsQueryDto,
        @Req() req: BaseRequest,
        @Res({ passthrough: true }) res: Response
    ) {
        if (getClaimsDTO.isHidden) varyBySession(req, res);
        const {
            page,
            pageSize,
            order,
            q,
            contentModel,
            topic,
            startDate,
            endDate,
            reviewStatus,
            sortBy,
        } = getClaimsDTO;
        const queryInputs = this._verifyInputsQuery(getClaimsDTO, req);
        const filters = {
            q,
            contentModel,
            topic,
            startDate,
            endDate,
            reviewStatus,
            sortBy,
        };
        const hasFilters = Object.values(filters).some(
            (value) => value !== undefined
        );

        try {
            const claims = await this.claimService.listAll(
                page,
                pageSize,
                order,
                queryInputs,
                hasFilters ? filters : undefined
            );

            const totalPages = Math.ceil(claims.total / pageSize);

            this.logger.log(
                `Found ${claims.total} claims. Page ${page} of ${totalPages}`
            );

            return {
                claims: claims.data,
                totalClaims: claims.total,
                totalPages,
                page,
                pageSize,
                ...(claims.contentModelCounts && {
                    contentModelCounts: claims.contentModelCounts,
                }),
            };
        } catch (error) {
            this.logger.error(error);
            throw error;
        }
    }

    @ApiTags("claim")
    @Post("api/claim")
    async create(@ZodBody(CreateClaimSchema) createClaimDTO: CreateClaimDto) {
        const claim = await this._createClaim(createClaimDTO);
        const personality = await this.personalityService.getById(
            claim.personalities[0]
        );
        const path = claim.slug
            ? `/personality/${personality.slug}/claim/${claim.slug}`
            : `/personality/${personality.slug}`;
        return {
            _id: claim._id,
            title: claim.title,
            path:
                claim.nameSpace !== NameSpaceEnum.Main
                    ? `/${claim.nameSpace}${path}`
                    : path,
        };
    }

    @ApiTags("claim")
    @Post("api/claim/image")
    async createClaimImage(
        @ZodBody(CreateImageClaimSchema) createClaimDTO: CreateImageClaimDto
    ) {
        const claim = await this._createClaim(createClaimDTO);

        const personality = claim.personalities[0]
            ? await this.personalityService.getById(claim.personalities[0])
            : null;
        const path = personality
            ? `/personality/${personality.slug}/claim/${claim.slug}`
            : `/claim/${claim.slug}`;
        return {
            title: claim.title,
            path:
                claim.nameSpace !== NameSpaceEnum.Main
                    ? `/${claim.nameSpace}${path}`
                    : path,
        };
    }

    @ApiTags("claim")
    @Post("api/claim/debate")
    async createClaimDebate(
        @ZodBody(CreateDebateClaimSchema) createClaimDTO: CreateDebateClaimDto,
        @Req() req: BaseRequest
    ) {
        const claim = await this._createClaim(createClaimDTO);

        const userRole = (
            req.user?.role as Record<string, Roles> | undefined
        )?.[claim.nameSpace];
        const path =
            userRole === Roles.Admin || userRole === Roles.SuperAdmin
                ? `/claim/${claim._id}/debate/edit`
                : `/claim/${claim._id}/debate`;
        return {
            title: claim.title,
            path:
                claim.nameSpace !== NameSpaceEnum.Main
                    ? `/${claim.nameSpace}${path}`
                    : path,
        };
    }

    @ApiTags("claim")
    @Post("api/claim/unattributed")
    async createUnattributedClaim(
        @ZodBody(CreateUnattributedClaimSchema)
        createClaimDTO: CreateUnattributedClaimDto
    ) {
        const claim = await this._createClaim(createClaimDTO, true);

        return {
            title: claim.title,
            path:
                claim.nameSpace !== NameSpaceEnum.Main
                    ? `/${claim.nameSpace}/claim/${claim.slug}`
                    : `/claim/${claim.slug}`,
        };
    }

    @ApiTags("claim")
    @Put("api/claim/debate/:debateId")
    async updateClaimDebate(
        @ZodParam("debateId", entityId) debateId: string,
        @ZodBody(UpdateDebateSchema) updateClaimDebateDto: UpdateDebateDto
    ) {
        const { content, personality, isLive } = updateClaimDebateDto;
        let newSpeech;

        const claimRevision = await this.claimRevisionService.getByContentId(
            debateId
        );

        if (!claimRevision) {
            throw new NotFoundException();
        }
        const claimRevisionId = claimRevision._id;

        if (content && personality) {
            newSpeech = await this.parserService.parse(
                updateClaimDebateDto.content,
                claimRevisionId,
                updateClaimDebateDto.personality as any
            );

            await this.debateService.addSpeechToDebate(debateId, newSpeech._id);
            return newSpeech;
        } else {
            return this.debateService.updateDebateStatus(debateId, isLive);
        }
    }

    private async _createClaim(
        createClaimDTO:
            | CreateClaimDto
            | CreateImageClaimDto
            | CreateDebateClaimDto
            | CreateUnattributedClaimDto,
        overrideCaptchaValidation = false
    ) {
        if (!overrideCaptchaValidation) {
            const validateCaptcha = await this.captchaService.validate(
                createClaimDTO.recaptcha ?? ""
            );
            if (!validateCaptcha) {
                throw new BadRequestException("Error validating captcha");
            }
        }
        return this.claimService.create(createClaimDTO);
    }

    @Public()
    // Polled by every live debate viewer; visitors behind CGNAT share an IP.
    @SkipThrottle()
    @Get("api/claim/:id")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    @ApiTags("claim")
    async getById(
        @ZodParam("id", entityId) claimId: string,
        @ZodQuery(GetClaimQuerySchema) query: GetClaimQueryDto,
        @Req() req: BaseRequest,
        @Res({ passthrough: true }) res: Response
    ) {
        varyBySession(req, res);
        return withVisiblePersonalities(
            await this.claimService.getById(claimId, query.nameSpace),
            req
        );
    }

    @ApiTags("claim")
    @Put("api/claim/:id")
    update(
        @ZodParam("id", entityId) claimId: string,
        @ZodBody(UpdateClaimSchema) updateClaimDTO: UpdateClaimDto
    ) {
        return this.claimService.update(claimId, updateClaimDTO);
    }

    @AdminOnly()
    @ApiTags("claim")
    @Put("api/claim/hidden/:id")
    async updateHiddenStatus(
        @ZodParam("id", entityId) claimId: string,
        @ZodBody(UpdateHiddenStatusSchema) body: UpdateHiddenStatusDto
    ): Promise<unknown> {
        const validateCaptcha = await this.captchaService.validate(
            body.recaptcha
        );
        if (!validateCaptcha) {
            throw new BadRequestException("Error validating captcha");
        }

        return this.claimService.hideOrUnhideClaim(
            claimId,
            body.isHidden,
            body.description
        );
    }

    @Public()
    @ApiTags("pages")
    @Get("personality/:personalitySlug/claim/:claimSlug/sentence/:data_hash")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    public async getClaimReviewPage(
        @Req() req: BaseRequest,
        @Res() res: Response
    ) {
        const { data_hash, personalitySlug, claimSlug } = req.params;
        const personality = await this.personalityService.getPersonalityBySlug(
            {
                slug: personalitySlug,
                isDeleted: false,
            },
            req.language
        );

        const claim = await this.claimService.getByPersonalityIdAndClaimSlug(
            personality._id,
            claimSlug,
            undefined,
            false
        );

        const sentence = await this.sentenceService.getByDataHash(data_hash);

        await this.returnClaimReviewPage(
            data_hash,
            req,
            res,
            claim,
            sentence,
            personality
        );
    }

    private async returnClaimReviewPage(
        data_hash: string,
        req: BaseRequest,
        res: Response,
        claim: any,
        content: ISentence | IImage,
        personality: any = null
    ) {
        const hideDescriptions: Record<string, any> = {};

        const reviewTask =
            await this.reviewTaskService.getReviewTaskByDataHashWithUsernames(
                data_hash
            );

        const storedReview = await this.claimReviewService.getReviewByDataHash(
            data_hash
        );
        const claimReview = toVisibleReview(storedReview, req);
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
        const enableInformativeNews =
            this.featureFlagService.isEnableInformativeNews();

        hideDescriptions[TargetModel.Claim] =
            await this.historyService.getDescriptionForHide(
                claim,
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
            personality,
            claim: withVisiblePersonalities(claim, req),
            content: await toVisibleContent(
                content,
                req,
                async () => storedReview
            ),
            reviewTask: toVisibleReviewTask(reviewTask, req),
            claimReview,
            sitekey: this.configService.get<string>("recaptcha_sitekey"),
            captcha: this.captchaService.getClientConfig(),
            hideDescriptions,
            enableCollaborativeEditor,
            enableEditorAnnotations,
            enableCopilotChatBot,
            enableReviewersUpdateReport,
            enableViewReportPreview,
            enableInformativeNews,
            websocketUrl: this.configService.get<string>("websocketUrl"),
            nameSpace: req.params.namespace,
        });

        await this.viewService.render(req, res, "/claim-review", queryObject);
    }

    @Public()
    @ApiTags("pages")
    @Get("claim/:claimId/image/:data_hash")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    public async getImageWithoutPersonalityClaimReviewPage(
        @Req() req: BaseRequest,
        @Res() res: Response
    ) {
        const validatedParams = GetByDataHashDto.parse({
            data_hash: req.params.data_hash,
        });

        const { data_hash } = validatedParams;

        const { claimId, namespace } = req.params;
        const claim = await this.claimService.getById(
            claimId,
            namespace as NameSpaceEnum
        );
        const image = await this.imageService.getByDataHash(data_hash);
        await this.returnClaimReviewPage(data_hash, req, res, claim, image);
    }

    @AdminOnly()
    @Get("claim/:claimId/debate/edit")
    @ApiTags("pages")
    @Header("Cache-Control", "private, max-age=60, must-revalidate")
    public async getDebateEditor(
        @Req() req: BaseRequest,
        @Res() res: Response
    ) {
        const parsedUrl = parse(req.url, true);
        const { claimId, namespace } = req.params;

        const claim = await this.claimService.getById(
            claimId,
            namespace as NameSpaceEnum
        );
        const editor = await this.editorService.getByReference(claim.contentId);
        claim.editor = editor;

        const queryObject = Object.assign(parsedUrl.query, {
            claim,
            sitekey: this.configService.get<string>("recaptcha_sitekey"),
            captcha: this.captchaService.getClientConfig(),
            nameSpace: req.params.namespace,
        });

        await this.viewService.render(req, res, "/debate-editor", queryObject);
    }

    @Public()
    @ApiTags("pages")
    @Get("claim/:claimId/debate")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    public async getDebate(@Req() req: BaseRequest, @Res() res: Response) {
        const parsedUrl = parse(req.url, true);
        const { claimId, namespace } = req.params;

        const claim = await this.claimService.getById(
            claimId,
            namespace as NameSpaceEnum
        );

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

        varyBySession(req, res);
        const queryObject = Object.assign(parsedUrl.query, {
            claim: withVisiblePersonalities(claim, req),
            sitekey: this.configService.get<string>("recaptcha_sitekey"),
            captcha: this.captchaService.getClientConfig(),
            websocketUrl: this.configService.get<string>("websocketUrl"),
            nameSpace: req.params.namespace,
            enableCollaborativeEditor,
            enableEditorAnnotations,
            enableCopilotChatBot,
            enableReviewersUpdateReport,
            enableViewReportPreview,
        });

        await this.viewService.render(req, res, "/debate-page", queryObject);
    }

    @Public()
    @ApiTags("pages")
    @Get("personality/:personalitySlug/claim/:claimSlug/image/:data_hash")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    public async getImageClaimReviewPage(
        @Req() req: BaseRequest,
        @Res() res: Response
    ) {
        const validatedParams = GetByDataHashDto.parse({
            data_hash: req.params.data_hash,
        });

        const { data_hash } = validatedParams;

        const { personalitySlug, claimSlug } = req.params;
        const personality = await this.personalityService.getPersonalityBySlug(
            {
                slug: personalitySlug,
                isDeleted: false,
            },
            req.language
        );

        const claim = await this.claimService.getByPersonalityIdAndClaimSlug(
            personality._id,
            claimSlug,
            undefined,
            false
        );

        const image = await this.imageService.getByDataHash(data_hash);

        await this.returnClaimReviewPage(
            data_hash,
            req,
            res,
            claim,
            image,
            personality
        );
    }

    @ApiTags("pages")
    @Get("claim/create")
    public async claimCreatePage(
        @ZodQuery(ClaimCreatePageQuerySchema) query: ClaimCreatePageQueryDto,
        @Req() req: BaseRequest,
        @Res() res: Response
    ) {
        const parsedUrl = parse(req.url, true);

        const verificationRequestGroup = query.verificationRequest
            ? await this.groupService.getByContentId(query.verificationRequest)
            : null;

        const personality = query.personality
            ? await this.personalityService.getClaimsByPersonalitySlug(
                  {
                      slug: query.personality,
                      isDeleted: false,
                  },
                  req.language
              )
            : null;

        const queryObject = Object.assign(parsedUrl.query, {
            personality,
            sitekey: this.configService.get<string>("recaptcha_sitekey"),
            captcha: this.captchaService.getClientConfig(),
            nameSpace: req.params.namespace,
            verificationRequestGroup,
        });

        await this.viewService.render(req, res, "/claim-create", queryObject);
    }

    @Public()
    @ApiTags("pages")
    @Get("claim")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    public async claimsWithoutPersonalityPage(
        @Req() req: BaseRequest,
        @Res() res: Response
    ) {
        const parsedUrl = parse(req.url, true);
        const queryObject = Object.assign(parsedUrl.query, {
            nameSpace: req.params.namespace,
        });

        await this.viewService.render(
            req,
            res,
            "/claim-list-page",
            queryObject
        );
    }

    @Public()
    @Redirect()
    @ApiTags("pages")
    @Get("claim/:claimSlug")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    public async imageClaimPage(@Req() req: BaseRequest, @Res() res: Response) {
        const { claimSlug, namespace = NameSpaceEnum.Main } = req.params;
        const parsedUrl = parse(req.url, true);
        const claim = await this.claimService.getByClaimSlug(claimSlug);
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

        this.redirectBasedOnPersonality(req, res, claim, namespace);

        varyBySession(req, res);
        const queryObject = Object.assign(parsedUrl.query, {
            claim: withVisiblePersonalities(claim, req),
            sitekey: this.configService.get<string>("recaptcha_sitekey"),
            captcha: this.captchaService.getClientConfig(),
            enableCollaborativeEditor,
            enableEditorAnnotations,
            enableCopilotChatBot,
            enableReviewersUpdateReport,
            enableViewReportPreview,
            websocketUrl: this.configService.get<string>("websocketUrl"),
            nameSpace: namespace,
        });

        await this.viewService.render(req, res, "/claim-page", queryObject);
    }

    @ApiTags("pages")
    @Get("claim/:claimSlug/revision/:revisionId")
    public async ClaimPageWithRevision(
        @Req() req: BaseRequest,
        @Res() res: Response
    ) {
        const { claimSlug, revisionId, namespace } = req.params;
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

        const claim = await this.claimService.getByClaimSlug(
            claimSlug,
            revisionId
        );

        varyBySession(req, res);
        const queryObject = Object.assign(parsedUrl.query, {
            claim: withVisiblePersonalities(claim, req),
            sitekey: this.configService.get<string>("recaptcha_sitekey"),
            captcha: this.captchaService.getClientConfig(),
            enableCollaborativeEditor,
            enableEditorAnnotations,
            enableCopilotChatBot: enableCopilotChatBot,
            enableReviewersUpdateReport,
            enableViewReportPreview,
            websocketUrl: this.configService.get<string>("websocketUrl"),
            nameSpace: namespace,
        });

        await this.viewService.render(req, res, "/claim-page", queryObject);
    }

    @Public()
    @ApiTags("pages")
    @Get("personality/:personalitySlug/claim/:claimSlug")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    public async personalityClaimPage(
        @Req() req: BaseRequest,
        @Res() res: Response
    ) {
        const hideDescriptions: any = {};
        const { personalitySlug, claimSlug, namespace } = req.params;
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

        const personality =
            await this.personalityService.getClaimsByPersonalitySlug(
                {
                    slug: personalitySlug,
                    isDeleted: false,
                },
                req.language
            );

        const claim = await this.claimService.getByPersonalityIdAndClaimSlug(
            personality._id,
            claimSlug
        );

        hideDescriptions[TargetModel.Claim] =
            await this.historyService.getDescriptionForHide(
                claim,
                TargetModel.Claim
            );

        varyBySession(req, res);
        const queryObject = Object.assign(parsedUrl.query, {
            personality,
            claim: withVisiblePersonalities(claim, req),
            sitekey: this.configService.get<string>("recaptcha_sitekey"),
            captcha: this.captchaService.getClientConfig(),
            enableCollaborativeEditor,
            enableEditorAnnotations,
            enableCopilotChatBot,
            enableReviewersUpdateReport,
            enableViewReportPreview,
            websocketUrl: this.configService.get<string>("websocketUrl"),
            hideDescriptions,
            nameSpace: namespace,
        });

        await this.viewService.render(req, res, "/claim-page", queryObject);
    }

    @ApiTags("pages")
    @Get("personality/:personalitySlug/claim/:claimSlug/revision/:revisionId")
    public async personalityClaimPageWithRevision(
        @Req() req: BaseRequest,
        @Res() res: Response
    ) {
        const { personalitySlug, claimSlug, revisionId, namespace } =
            req.params;
        const parsedUrl = parse(req.url, true);
        const personality =
            await this.personalityService.getClaimsByPersonalitySlug(
                {
                    slug: personalitySlug,
                    isDeleted: false,
                },
                req.language
            );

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

        const claim = await this.claimService.getByPersonalityIdAndClaimSlug(
            personality._id,
            claimSlug,
            revisionId
        );

        varyBySession(req, res);
        const queryObject = Object.assign(parsedUrl.query, {
            personality,
            claim: withVisiblePersonalities(claim, req),
            enableCollaborativeEditor,
            enableEditorAnnotations,
            enableCopilotChatBot: enableCopilotChatBot,
            enableReviewersUpdateReport,
            enableViewReportPreview,
            websocketUrl: this.configService.get<string>("websocketUrl"),
            nameSpace: namespace,
        });

        await this.viewService.render(req, res, "/claim-page", queryObject);
    }

    @Public()
    @ApiTags("pages")
    @Get("personality/:personalitySlug/claim/:claimSlug/sources")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    public async sourcesClaimPage(@Req() req: Request, @Res() res: Response) {
        const { personalitySlug, claimSlug, namespace } = req.params;
        const parsedUrl = parse(req.url, true);

        const personality = await this.personalityService.getPersonalityBySlug({
            slug: personalitySlug,
            isDeleted: false,
        });

        const claim = await this.claimService.getByPersonalityIdAndClaimSlug(
            personality._id,
            claimSlug,
            undefined,
            false
        );

        const queryObject = Object.assign(parsedUrl.query, {
            targetId: claim._id,
            nameSpace: namespace,
        });

        await this.viewService.render(
            req,
            res,
            "/claim-sources-page",
            queryObject
        );
    }

    @Public()
    @ApiTags("pages")
    @Get(
        "personality/:personalitySlug/claim/:claimSlug/sentence/:data_hash/sources"
    )
    @Header("Cache-Control", "max-age=60, must-revalidate")
    public async sourcesReportPage(@Req() req: Request, @Res() res: Response) {
        const { data_hash, personalitySlug, claimSlug } = req.params;
        const parsedUrl = parse(req.url, true);

        const personality = await this.personalityService.getPersonalityBySlug({
            slug: personalitySlug,
            isDeleted: false,
        });

        const claim = await this.claimService.getByPersonalityIdAndClaimSlug(
            personality._id,
            claimSlug,
            undefined,
            false
        );

        const report = await this.claimReviewService.getReport({
            personality: personality._id,
            claim: claim._id,
            data_hash,
        });

        const queryObject = Object.assign(parsedUrl.query, {
            targetId: report?._id,
            nameSpace: req.params.namespace,
        });

        await this.viewService.render(
            req,
            res,
            "/claim-sources-page",
            queryObject
        );
    }

    @ApiTags("pages")
    @Get("claim/:claimSlug/history")
    public async claimWithoutPersonalityHistoryPage(
        @Req() req: Request,
        @Res() res: Response
    ) {
        const { claimSlug, namespace } = req.params;
        const parsedUrl = parse(req.url, true);

        const claim = await this.claimService.getByClaimSlug(claimSlug);

        const queryObject = Object.assign(parsedUrl.query, {
            targetId: claim._id,
            targetModel: TargetModel.Claim,
            nameSpace: namespace,
        });

        await this.viewService.render(req, res, "/history-page", queryObject);
    }

    @Public()
    @ApiTags("pages")
    @Get("claim/:claimSlug/sources")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    public async claimWithoutPersonalitySourcesPage(
        @Req() req: Request,
        @Res() res: Response
    ) {
        const { claimSlug, namespace } = req.params;
        const parsedUrl = parse(req.url, true);

        const claim = await this.claimService.getByClaimSlug(
            claimSlug,
            undefined,
            false
        );

        const queryObject = Object.assign(parsedUrl.query, {
            targetId: claim._id,
            nameSpace: namespace,
        });

        await this.viewService.render(req, res, "/sources-page", queryObject);
    }

    @ApiTags("pages")
    @Get("personality/:personalitySlug/claim/:claimSlug/history")
    public async ClaimHistoryPage(@Req() req: Request, @Res() res: Response) {
        const { personalitySlug, claimSlug, namespace } = req.params;
        const parsedUrl = parse(req.url, true);

        const personality =
            await this.personalityService.getClaimsByPersonalitySlug({
                slug: personalitySlug,
                isDeleted: false,
            });

        const claim = await this.claimService.getByPersonalityIdAndClaimSlug(
            personality._id,
            claimSlug
        );

        const queryObject = Object.assign(parsedUrl.query, {
            targetId: claim._id,
            targetModel: TargetModel.Claim,
            nameSpace: namespace,
        });

        await this.viewService.render(req, res, "/history-page", queryObject);
    }

    @ApiTags("pages")
    @Get(
        "personality/:personalitySlug/claim/:claimSlug/sentence/:data_hash/history"
    )
    public async ClaimReviewHistoryPage(
        @Req() req: Request,
        @Res() res: Response
    ) {
        const { data_hash } = req.params;
        const parsedUrl = parse(req.url, true);

        const reviewTask = await this.reviewTaskService.getReviewTaskByDataHash(
            data_hash
        );
        if (!reviewTask) {
            throw new NotFoundException();
        }

        const queryObject = Object.assign(parsedUrl.query, {
            targetId: reviewTask._id,
            targetModel: TargetModel.ReviewTask,
            nameSpace: req.params.namespace,
        });

        await this.viewService.render(req, res, "/history-page", queryObject);
    }

    @Public()
    @Redirect()
    @ApiTags("pages")
    @Get("claim/:claimSlug/sentence/:data_hash")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    public async getClaimReviewPageWithoutPersonality(
        @Req() req: BaseRequest,
        @Res() res: Response
    ) {
        const {
            data_hash,
            claimSlug,
            namespace = NameSpaceEnum.Main,
        } = req.params;

        const claim = await this.claimService.getByClaimSlug(
            claimSlug,
            undefined,
            false
        );
        this.redirectBasedOnPersonality(req, res, claim, namespace, data_hash);
        const sentence = await this.sentenceService.getByDataHash(data_hash);

        await this.returnClaimReviewPage(data_hash, req, res, claim, sentence);
    }

    private redirectBasedOnPersonality(
        req: BaseRequest,
        res: Response,
        claim: any,
        namespace: string,
        data_hash: string | null = null
    ) {
        const { slug } = claim;
        if (claim.personalities.length <= 0) {
            return;
        }
        // The page of a hidden personality is only there for admins
        const personalities = toVisiblePersonalities<any>(
            claim.personalities,
            req
        );
        if (personalities.length <= 0) {
            throw new NotFoundException();
        }

        const personalitySlug = slugify(personalities[0].name, {
            lower: true,
            strict: true,
        });

        let redirectUrl =
            namespace !== NameSpaceEnum.Main
                ? `/${namespace}/personality/${personalitySlug}/claim/${slug}`
                : `/personality/${personalitySlug}/claim/${slug}`;

        if (data_hash) {
            redirectUrl += `/sentence/${data_hash}`;
        }

        return res.redirect(redirectUrl);
    }
}
