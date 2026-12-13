import {
    BadRequestException,
    Body,
    Controller,
    Get,
    Header,
    Inject,
    Logger,
    Param,
    Post,
    Put,
    Query,
    Req,
    Res,
} from "@nestjs/common";
import { parse } from "url";
import type { Request, Response } from "express";
import { SkipThrottle } from "@nestjs/throttler";
import { ViewService } from "../view/view.service";
import { GetPersonalities } from "./dto/get-personalities.dto";
import {
    CreatePersonalityDto,
    CreatePersonalitySchema,
    PersonalityIdParam,
    UpdatePersonalityDto,
    UpdatePersonalitySchema,
} from "./dto/personality.dto";
import { ZodBody, ZodParam } from "../common/validation";
import {
    Public,
    AdminOnly,
    FactCheckerOnly,
} from "../auth/decorators/auth.decorator";
import { TargetModel } from "../history/schema/history.schema";
import type { BaseRequest } from "../types";
import { ApiTags } from "@nestjs/swagger";
import { ConfigService } from "@nestjs/config";
import { CaptchaService } from "../captcha/captcha.service";
import { HistoryService } from "../history/history.service";
import type { IPersonalityService } from "../interfaces/personality.service.interface";
import { toError } from "../util/error-handling";

@Controller(":namespace?")
export class PersonalityController {
    private readonly logger = new Logger("PersonalityController");
    constructor(
        @Inject("PersonalityService")
        private readonly personalityService: IPersonalityService,
        private viewService: ViewService,
        private configService: ConfigService,
        private captchaService: CaptchaService,
        private historyService: HistoryService
    ) {}

    @Public()
    @ApiTags("personality")
    @Get("api/personality")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    async listAll(@Query() getPersonalities: GetPersonalities) {
        return this.personalityService.combinedListAll(getPersonalities);
    }

    @FactCheckerOnly()
    @ApiTags("personality")
    @Post("api/personality")
    create(@ZodBody(CreatePersonalitySchema) body: CreatePersonalityDto) {
        return this.personalityService.create(body);
    }

    @Public()
    // The debate page fetches one personality per speech; visitors behind
    // CGNAT share an IP.
    @SkipThrottle()
    @ApiTags("personality")
    @Get("api/personality/:id")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    async get(
        @Param("id") personalityId: string,
        @Query() query: { language?: string; nameSpace?: string }
    ) {
        return this.personalityService
            .getById(personalityId, query) // TODO: get language from request object in the future
            .catch((err) => {
                this.logger.error(err);
            });
    }

    @AdminOnly()
    @ApiTags("personality")
    @Put("api/personality/:id")
    update(
        @ZodParam("id", PersonalityIdParam) personalityId: string,
        @ZodBody(UpdatePersonalitySchema) body: UpdatePersonalityDto
    ) {
        return this.personalityService.update(personalityId, body);
    }

    @AdminOnly()
    @ApiTags("personality")
    @Get("api/personality/:id/stored")
    getStored(@ZodParam("id", PersonalityIdParam) personalityId: string) {
        return this.personalityService.getStored(personalityId);
    }

    @AdminOnly()
    @ApiTags("personality")
    @Put("api/personality/hidden/:id")
    async updateHiddenStatus(
        @Param("id") personalityId: string,
        @Body()
        body: { recaptcha: string; isHidden: boolean; description: string }
    ) {
        const validateCaptcha = await this.captchaService.validate(
            body.recaptcha
        );
        if (!validateCaptcha) {
            throw new BadRequestException("Error validating captcha");
        }

        return this.personalityService.hideOrUnhidePersonality(
            personalityId,
            body.isHidden,
            body.description
        );
    }

    @Public()
    @ApiTags("personality")
    @Get("api/personality/:id/reviews")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    getReviewStats(@Param("id") personalityId: string) {
        return this.personalityService
            .getReviewStats(personalityId)
            .catch((err) => {
                this.logger.error(err);
            });
    }

    // The page only serves to create a personality, which is staff only.
    @FactCheckerOnly()
    @ApiTags("pages")
    @Get("personality/search")
    public async personalityCreateSearch(
        @Req() req: Request,
        @Res() res: Response
    ) {
        const parsedUrl = parse(req.url, true);
        const queryObject = Object.assign(parsedUrl.query, {
            nameSpace: req.params.namespace,
        });

        await this.viewService.render(
            req,
            res,
            "/personality-create-search",
            queryObject
        );
    }

    @Public()
    @ApiTags("pages")
    @Get("personality/:slug")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    public async personalityPage(
        @Req() req: BaseRequest,
        @Res() res: Response
    ) {
        const slug = req.params.slug;
        const hideDescriptions: any = {};
        const parsedUrl = parse(req.url, true);

        const personality =
            await this.personalityService.getClaimsByPersonalitySlug(
                {
                    slug,
                    isDeleted: false,
                },
                req.language
            );

        let personalities: any[] = [];
        try {
            ({ personalities } = await this.personalityService.combinedListAll({
                language: req.language,
                order: "random",
                pageSize: 6,
                fetchOnly: true,
                filter: personality._id,
            }));
        } catch (error) {
            const err = toError(error);
            this.logger.error(
                `Failed to fetch related personalities for "${slug}": ${err.message}`
            );
        }

        try {
            hideDescriptions[TargetModel.Personality] =
                await this.historyService.getDescriptionForHide(
                    personality,
                    TargetModel.Personality
                );
        } catch (error) {
            const err = toError(error);
            this.logger.error(
                `Failed to fetch hide descriptions for "${slug}": ${err.message}`
            );
        }

        const queryObject = Object.assign(parsedUrl.query, {
            personality,
            personalities,
            hideDescriptions,
            nameSpace: req.params.namespace,
            sitekey: this.configService.get<string>("recaptcha_sitekey"),
            captcha: this.captchaService.getClientConfig(),
        });

        await this.viewService.render(
            req,
            res,
            "/personality-page",
            queryObject
        );
    }

    @Public()
    @ApiTags("pages")
    @Get("personality")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    public async personalityList(@Req() req: Request, @Res() res: Response) {
        const parsedUrl = parse(req.url, true);

        const queryObject = Object.assign(parsedUrl.query, {
            nameSpace: req.params.namespace,
        });

        await this.viewService.render(
            req,
            res,
            "/personality-list",
            queryObject
        );
    }

    @ApiTags("pages")
    @Get("personality/:slug/history")
    public async personalityHistoryPage(
        @Req() req: Request,
        @Res() res: Response
    ) {
        const parsedUrl = parse(req.url, true);

        const personality =
            await this.personalityService.getClaimsByPersonalitySlug({
                slug: req.params.slug,
                isDeleted: false,
            });

        const queryObject = Object.assign(parsedUrl.query, {
            targetId: personality._id,
            targetModel: TargetModel.Personality,
            nameSpace: req.params.namespace,
        });

        await this.viewService.render(req, res, "/history-page", queryObject);
    }
}
