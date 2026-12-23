import {
    Controller,
    Get,
    Header,
    Inject,
    Redirect,
    Req,
    Res,
} from "@nestjs/common";
import { ViewService } from "../view/view.service";
import type { Response } from "express";
import { parse } from "url";
import { StatsService } from "../stats/stats.service";
import { Public } from "../auth/decorators/auth.decorator";
import type { BaseRequest } from "../types";
import type { IClaimRevisionService } from "../interfaces/claim-revision.service.interface";
import { ApiTags } from "@nestjs/swagger";
import { NameSpaceEnum } from "../auth/name-space/mongo/schemas/name-space.schema";
import type { IPersonalityService } from "../interfaces/personality.service.interface";
import { EventsStatus } from "../types/enums";
import type { FindAllResponse } from "../events/types/event.interfaces";
import { FeatureFlagService } from "../feature-flag/feature-flag.service";
import type { IClaimReviewService } from "../interfaces/claim-review.service.interface";
import type { IEventsService } from "../interfaces/event.service.interface";
import type { IDebateService } from "../interfaces/debate.service.interface";

@Controller("/")
export class HomeController {
    constructor(
        private viewService: ViewService,
        @Inject("PersonalityService")
        private readonly personalityService: IPersonalityService,
        private statsService: StatsService,
        @Inject("DebateService") private debateService: IDebateService,
        @Inject("ClaimRevisionService")
        private claimRevisionService: IClaimRevisionService,
        @Inject("ClaimReviewService")
        private claimReviewService: IClaimReviewService,
        @Inject("EventsService") private readonly eventsService: IEventsService,
        private featureFlagService: FeatureFlagService
    ) {}

    @ApiTags("pages")
    @Get("/home/:namespace?")
    @Redirect()
    redirect(@Res() res: any) {
        return res.redirect("/");
    }

    @Public()
    @ApiTags("pages")
    @Get("/:namespace?")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    public async showHome(@Req() req: BaseRequest, @Res() res: Response) {
        const parsedUrl = parse(req.url, true);
        const isEventsEnabled = this.featureFlagService.isEnableEventsFeature();

        const reviews = await this.claimReviewService.listAll({
            page: 0,
            pageSize: 6,
            order: "asc",
            query: {
                isHidden: false,
                isDeleted: false,
                nameSpace: req.params.namespace || NameSpaceEnum.Main,
            },
            latest: true,
        });

        let eventsData: FindAllResponse | null = null;

        if (isEventsEnabled) {
            eventsData = await this.eventsService.findAll({
                page: 0,
                pageSize: 6,
                order: "desc",
                status: EventsStatus.FINALIZED,
            });
        }

        const { personalities } = await this.personalityService.combinedListAll(
            {
                language: req.language,
                order: "random",
                pageSize: 6,
                fetchOnly: true,
            }
        );

        //TODO: Get live debates from namespaces
        const liveDebates = await this.debateService.listAll(0, 6, "asc", {
            isLive: true,
        });

        const claims = await Promise.all(
            liveDebates.map(async (debate: any) => {
                const debateRevision =
                    await this.claimRevisionService.getByContentId(debate._id);
                if (!debateRevision) {
                    return { title: "", claimId: null, personalities: [] };
                }
                const personalities = await Promise.all(
                    (debateRevision.personalities ?? []).map((personality) =>
                        personality
                            ? this.personalityService.getById(personality, {
                                  language: req.language,
                                  nameSpace:
                                      req.params.namespace ||
                                      NameSpaceEnum.Main,
                              })
                            : Promise.resolve(undefined)
                    )
                );
                return {
                    title: debateRevision.title,
                    claimId: debateRevision.claimId,
                    personalities,
                };
            })
        );

        const stats = await this.statsService.getHomeStats();

        const queryObject = Object.assign(parsedUrl.query, {
            personalities,
            stats,
            claims,
            reviews: reviews.data,
            eventsData: eventsData,
            enableEventsFeature: isEventsEnabled,
            nameSpace: req.params.namespace || NameSpaceEnum.Main,
        });

        await this.viewService.render(req, res, "/home-page", queryObject);
    }
}
