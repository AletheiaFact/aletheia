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
import { CreatePersonalityDTO } from "./dto/create-personality.dto";
import { Public, AdminOnly } from "../auth/decorators/auth.decorator";
import { TargetModel } from "../history/schema/history.schema";
import { administersAnyNameSpace } from "../auth/viewer";
import { varyBySession } from "../common/response-cache";
import type { BaseRequest } from "../types";
import { ApiTags } from "@nestjs/swagger";
import { ConfigService } from "@nestjs/config";
import { CaptchaService } from "../captcha/captcha.service";
import { HistoryService } from "../history/history.service";
import type { IPersonalityService } from "../interfaces/personality.service.interface";
import { toError } from "../util/error-handling";
import { DuplicateKeyError } from "../database/errors";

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
    async listAll(
        @Query() getPersonalities: GetPersonalities,
        @Req() req: BaseRequest,
        @Res({ passthrough: true }) res: Response
    ) {
        const wantsHidden = !!getPersonalities.isHidden;
        if (wantsHidden) varyBySession(req, res);
        return this.personalityService.combinedListAll({
            ...getPersonalities,
            isHidden: wantsHidden && administersAnyNameSpace(req),
        });
    }

    @ApiTags("personality")
    @Post("api/personality")
    async create(@Body() createPersonality: CreatePersonalityDTO) {
        try {
            return await this.personalityService.create(createPersonality);
        } catch (error) {
            // Backend-neutral duplicate-key errors (Postgres path) surface as
            // HTTP 409 via AllExceptionsFilter. The Mongo path below keeps its
            // historical swallow-and-log behavior (documented divergence).
            if (error instanceof DuplicateKeyError) {
                throw error;
            }
            const err = toError(error);
            if (
                err.name === "MongoError" &&
                err.keyPattern &&
                err.keyPattern.wikidata
            ) {
                err.message = `Personality with wikidata id ${err.keyValue?.wikidata} already exists`;
            }
            this.logger.error(err.message, err.stack);
        }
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

    @ApiTags("personality")
    @Put("api/personality/:id")
    async update(
        @Param("id") personalityId: string,
        @Body() body: Partial<CreatePersonalityDTO>
    ) {
        return this.personalityService.update(personalityId, body);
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
