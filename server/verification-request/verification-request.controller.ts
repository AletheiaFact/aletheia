import {
    BadRequestException,
    Inject,
    NotFoundException,
    Controller,
    Post,
    Get,
    Res,
    Req,
    Header,
    Put,
    Logger,
} from "@nestjs/common";
import { ApiTags, ApiQuery } from "@nestjs/swagger";
import type {
    IVerificationRequestService,
    IVerificationRequestStatsService,
} from "../interfaces/verification-request.service.interface";
import type { BaseRequest } from "../types";
import { parse } from "url";
import { ConfigService } from "@nestjs/config";
import { toVisiblePersonalities } from "../personality/visible-personalities";
import { toResponseVerificationRequest } from "./shared/verification-request.rules";
import { ViewService } from "../view/view.service";
import type { Response } from "express";
import { toVisibleReviewTask } from "../review-task/public-review-task";
import { varyBySession } from "../common/response-cache";
import { ReviewTaskService } from "../review-task/review-task.service";
import {
    CreateVerificationRequestDto,
    CreateVerificationRequestSchema,
    DataHashParam,
    ListVerificationRequestsQueryDto,
    ListVerificationRequestsQuerySchema,
    PersonalitiesQuerySchema,
    RemoveFromGroupSchema,
    SearchVerificationRequestsQueryDto,
    SearchVerificationRequestsQuerySchema,
    UpdateVerificationRequestDto,
    UpdateVerificationRequestSchema,
    VerificationRequestIdParam,
    VerificationRequestTopicsDto,
    VerificationRequestTopicsSchema,
} from "./dto/verification-request.dto";
import { ZodBody, ZodParam, ZodQuery } from "../common/validation";
import { CaptchaService } from "../captcha/captcha.service";
import { TargetModel } from "../history/schema/history.schema";

import { VerificationRequestStateMachineService } from "./state-machine/verification-request.state-machine.service";
import {
    Public,
    AdminOnly,
    RegularUserOnly,
    FactCheckerOnly,
} from "../auth/decorators/auth.decorator";
import { StatsDto } from "./dto/stats-verification-request-dto";
import { Roles } from "../auth/ability/ability.factory";
import { WikidataService } from "../wikidata/wikidata.service";
import { PersonalityWithWikidataDto } from "./dto/personality-with-wikidata.dto";
import { toError } from "../util/error-handling";

@Controller(":namespace?")
export class VerificationRequestController {
    private readonly logger = new Logger(VerificationRequestController.name);

    constructor(
        @Inject("VerificationRequestService")
        private verificationRequestService: IVerificationRequestService,
        @Inject("VerificationRequestStatsService")
        private readonly verificationRequestStatsService: IVerificationRequestStatsService,
        private configService: ConfigService,
        private viewService: ViewService,
        private reviewTaskService: ReviewTaskService,
        private captchaService: CaptchaService,
        private readonly verificationRequestStateMachineService: VerificationRequestStateMachineService,
        private readonly wikidataService: WikidataService
    ) {}

    @ApiTags("verification-request")
    @Get("api/verification-request/stats")
    @Header("Cache-Control", "max-age=300, must-revalidate")
    @Public()
    public async getStats(): Promise<StatsDto> {
        return this.verificationRequestStatsService.getStats();
    }

    @ApiTags("verification-request")
    @Get("api/verification-request")
    @Public()
    public async listAll(
        @ZodQuery(ListVerificationRequestsQuerySchema)
        getVerificationRequest: ListVerificationRequestsQueryDto,
        @Req() req: BaseRequest,
        @Res({ passthrough: true }) res: Response
    ) {
        varyBySession(req, res);
        const {
            pageSize,
            page,
            contentFilters,
            topics,
            order,
            startDate,
            endDate,
            severity,
            sourceChannel,
            status,
            impactArea,
        } = getVerificationRequest;

        const [verificationRequests, totalVerificationRequests] =
            await Promise.all([
                this.verificationRequestService.listAll({
                    contentFilters,
                    topics,
                    page,
                    pageSize: String(pageSize),
                    order,
                    startDate,
                    endDate,
                    severity,
                    sourceChannel,
                    status,
                    impactArea,
                }),
                this.verificationRequestService.count({
                    contentFilters,
                    topics,
                    startDate,
                    endDate,
                    severity,
                    sourceChannel,
                    status,
                    impactArea,
                }),
            ]);

        const totalPages = Math.ceil(totalVerificationRequests / pageSize);

        return {
            verificationRequests: verificationRequests.map((request) =>
                toResponseVerificationRequest(request, req)
            ),
            totalVerificationRequests,
            totalPages,
            page,
            pageSize,
        };
    }

    @ApiTags("verification-request")
    @Get("api/verification-request/search")
    @Header("Cache-Control", "private, max-age=60, must-revalidate")
    @ApiQuery({
        name: "sourceUrl",
        required: false,
        description: "Filter by source URL (exact match on Source.href)",
    })
    @ApiQuery({
        name: "searchContent",
        required: false,
        description: "Regex search on verification request content",
    })
    @ApiQuery({
        name: "pageSize",
        required: false,
        type: Number,
        description: "Number of results to return",
    })
    public async getAll(
        @ZodQuery(SearchVerificationRequestsQuerySchema)
        getVerificationRequest: SearchVerificationRequestsQueryDto,
        @Req() req: BaseRequest
    ) {
        if (getVerificationRequest.sourceUrl) {
            const found = await this.verificationRequestService.findBySourceUrl(
                getVerificationRequest.sourceUrl,
                { pageSize: getVerificationRequest.pageSize }
            );
            return found.map((request) =>
                toResponseVerificationRequest(request, req)
            );
        }
        const found = await this.verificationRequestService.findAll(
            getVerificationRequest
        );
        return found.map((request) =>
            toResponseVerificationRequest(request, req)
        );
    }

    @ApiTags("verification-request")
    @Get("api/verification-request/:id")
    @Header("Cache-Control", "private, max-age=60, must-revalidate")
    public async getById(
        @ZodParam("id", VerificationRequestIdParam)
        verificationRequestId: string,
        @Req() req: BaseRequest
    ) {
        return toResponseVerificationRequest(
            await this.verificationRequestService.getById(
                verificationRequestId
            ),
            req
        );
    }

    /**
     * Get personalities associated with a verification request, enriched with Wikidata information
     * @param verificationRequestId - The verification request ID
     * @param language - Language code for Wikidata labels (default: 'en')
     * @returns Array of personalities with Wikidata avatar and metadata
     */
    @ApiTags("verification-request")
    @Get("api/verification-request/:id/personalities")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    @Public()
    public async getPersonalitiesWithWikidata(
        @ZodParam("id", VerificationRequestIdParam)
        verificationRequestId: string,
        @ZodQuery(PersonalitiesQuerySchema) { language }: { language: string },
        @Req() req: BaseRequest
    ): Promise<PersonalityWithWikidataDto[]> {
        const verificationRequest =
            await this.verificationRequestService.getByIdWithPopulatedFields(
                verificationRequestId,
                ["identifiedData"]
            );

        if (
            !verificationRequest?.identifiedData ||
            verificationRequest.identifiedData.length === 0
        ) {
            this.logger.debug(
                `No identifiedData found for VR ${verificationRequestId}`
            );
            return [];
        }

        this.logger.debug(
            `Found ${verificationRequest.identifiedData.length} personalities for VR ${verificationRequestId}`
        );

        const personalities: PersonalityWithWikidataDto[] = await Promise.all(
            toVisiblePersonalities(
                verificationRequest.identifiedData as any[],
                req
            ).map(
                async (
                    personality: any
                ): Promise<PersonalityWithWikidataDto> => {
                    if (!personality?.name) {
                        this.logger.warn(
                            `Personality missing name field for VR ${verificationRequestId}`
                        );
                        return {
                            personalityId: personality._id?.toString() || "",
                            name: "Unknown",
                            slug: "",
                            description: null,
                            avatar: null,
                            wikidata: null,
                        };
                    }

                    const baseData = {
                        personalityId: personality._id.toString(),
                        name: personality.name,
                        slug: personality.slug || "",
                        description: personality.description || null,
                    };

                    if (!personality.wikidata) {
                        this.logger.debug(
                            `Personality ${personality.name} has no wikidata ID`
                        );
                        return {
                            ...baseData,
                            avatar: null,
                            wikidata: null,
                        };
                    }

                    try {
                        const wikidataProps =
                            await this.wikidataService.fetchProperties({
                                wikidataId: personality.wikidata,
                                language,
                            });

                        return {
                            ...baseData,
                            name: wikidataProps.name || personality.name,
                            description:
                                wikidataProps.description ||
                                personality.description ||
                                null,
                            avatar: wikidataProps.avatar || null,
                            wikidata: personality.wikidata,
                        };
                    } catch (error) {
                        const err = toError(error);
                        this.logger.error(
                            `Error fetching wikidata for personality ${personality.name} (${personality.wikidata}):`,
                            err.message
                        );

                        return {
                            ...baseData,
                            avatar: null,
                            wikidata: personality.wikidata,
                        };
                    }
                }
            )
        );

        return personalities;
    }

    @ApiTags("verification-request")
    @Post("api/verification-request")
    async create(
        @Req() req: BaseRequest,
        @ZodBody(CreateVerificationRequestSchema)
        verificationRequestBody: CreateVerificationRequestDto
    ) {
        const isM2MUser = req.user?.role?.main === Roles.Integration;

        if (!isM2MUser) {
            this.logger.log("Regular user request - validating CAPTCHA");
            const validateCaptcha = await this.captchaService.validate(
                verificationRequestBody.recaptcha ?? ""
            );
            if (!validateCaptcha) {
                throw new BadRequestException("Error validating captcha");
            }
        } else {
            this.logger.log("M2M user request - skipping CAPTCHA validation");
        }

        return toResponseVerificationRequest(
            await this.verificationRequestStateMachineService.request(
                verificationRequestBody,
                req.user
            ),
            req
        );
    }

    @ApiTags("pages")
    @Get("verification-request/create")
    @FactCheckerOnly()
    public async VerificationRequestCreatePage(
        @Req() req: BaseRequest,
        @Res() res: Response
    ) {
        const parsedUrl = parse(req.url, true);
        const queryObject = Object.assign(parsedUrl.query, {
            sitekey: this.configService.get<string>("recaptcha_sitekey"),
            captcha: this.captchaService.getClientConfig(),
            nameSpace: req.params.namespace,
        });

        await this.viewService.render(
            req,
            res,

            "/verification-request-create",

            queryObject
        );
    }

    @ApiTags("verification-request")
    @Put("api/verification-request/:verificationRequestId")
    @AdminOnly()
    async updateVerificationRequest(
        @ZodParam("verificationRequestId", VerificationRequestIdParam)
        verificationRequestId: string,
        @ZodBody(UpdateVerificationRequestSchema)
        updateVerificationRequestDto: UpdateVerificationRequestDto,
        @Req() req: BaseRequest
    ) {
        return toResponseVerificationRequest(
            await this.verificationRequestService.update(
                verificationRequestId,
                updateVerificationRequestDto
            ),
            req
        );
    }

    @ApiTags("verification-request")
    @Put("api/verification-request/:data_hash/topics")
    async updateVerificationRequestWithTopics(
        @ZodParam("data_hash", DataHashParam) data_hash: string,
        @ZodBody(VerificationRequestTopicsSchema)
        topics: VerificationRequestTopicsDto,
        @Req() req: BaseRequest
    ) {
        return toResponseVerificationRequest(
            await this.verificationRequestService.updateVerificationRequestWithTopics(
                topics,
                data_hash
            ),
            req
        );
    }

    @ApiTags("verification-request")
    @Put("api/verification-request/:verificationRequestId/group")
    async removeVerificationRequestFromGroup(
        @ZodParam("verificationRequestId", VerificationRequestIdParam)
        verificationRequestId: string,
        @ZodBody(RemoveFromGroupSchema) { group }: { group: string },
        @Req() req: BaseRequest
    ) {
        return toResponseVerificationRequest(
            await this.verificationRequestService.removeVerificationRequestFromGroup(
                verificationRequestId,
                group
            ),
            req
        );
    }

    @ApiTags("pages")
    @Get("verification-request")
    @Header("Cache-Control", "no-cache")
    @Public()
    public async verificationRequestPage(
        @Req() req: BaseRequest,
        @Res() res: Response
    ) {
        const parsedUrl = parse(req.url, true);
        const queryObject = Object.assign(parsedUrl.query, {
            nameSpace: req.params.namespace,
            sitekey: this.configService.get<string>("recaptcha_sitekey"),
            captcha: this.captchaService.getClientConfig(),
        });

        await this.viewService.render(
            req,
            res,
            "/verification-request-page",
            queryObject
        );
    }

    @Public()
    @ApiTags("pages")
    @Get("verification-request/:dataHash")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    public async verificationRequestReviewPage(
        @Req() req: BaseRequest,
        @Res() res: Response
    ) {
        // TODO: considering a different speech, we need improve the filter for recommendations
        // As example, if the personality is different, or if the topic could be similar or happenend in the same event

        const parsedUrl = parse(req.url, true);
        const { dataHash } = req.params;

        const verificationRequest =
            await this.verificationRequestService.findByDataHash(dataHash);

        if (!verificationRequest) {
            throw new NotFoundException(
                `Verification request not found for hash ${dataHash}`
            );
        }

        const reviewTask =
            await this.reviewTaskService.getReviewTaskByDataHashWithUsernames(
                dataHash
            );
        const recommendationFilter = verificationRequest.group?.content?.map(
            (v: any) => v._id
        ) || [verificationRequest?._id];

        const recommendations =
            await this.verificationRequestService.findSimilarRequests(
                verificationRequest.embedding ?? [],
                recommendationFilter,
                5
            );

        varyBySession(req, res);
        const queryObject = Object.assign(parsedUrl.query, {
            reviewTask: toVisibleReviewTask(reviewTask, req),
            recommendations: recommendations.map((request) =>
                toResponseVerificationRequest(request, req)
            ),
            sitekey: this.configService.get<string>("recaptcha_sitekey"),
            captcha: this.captchaService.getClientConfig(),
            hideDescriptions: {},
            websocketUrl: this.configService.get<string>("websocketUrl"),
            nameSpace: req.params.namespace,
            verificationRequest: toResponseVerificationRequest(
                verificationRequest,
                req
            ),
        });
        await this.viewService.render(
            req,
            res,
            "/verification-request-review-page",
            queryObject
        );
    }

    @ApiTags("pages")
    @RegularUserOnly()
    @Get("verification-request/:data_hash/:viewType")
    public async verificationRequestPageHistoryOrTracking(
        @Req() req: BaseRequest,
        @Res() res: Response
    ) {
        const parsedUrl = parse(req.url, true);
        const { data_hash, viewType } = req.params;

        const verificationRequest =
            await this.verificationRequestService.findByDataHash(data_hash);

        if (!verificationRequest) {
            throw new NotFoundException(
                `Verification request not found for hash ${data_hash}`
            );
        }

        const view =
            viewType === "history" ? "/history-page" : "/tracking-page";

        const queryObject = Object.assign(
            parsedUrl.query,
            viewType === "history"
                ? {
                      targetId: verificationRequest._id,
                      targetModel: TargetModel.VerificationRequest,
                  }
                : {
                      verificationRequestId: verificationRequest._id,
                  }
        );

        await this.viewService.render(req, res, view, queryObject);
    }
}
