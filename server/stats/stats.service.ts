import { Inject, Injectable, Scope } from "@nestjs/common";
import type { IClaimService } from "../interfaces/claim.service.interface";
import { REQUEST } from "@nestjs/core";
import type { BaseRequest } from "../types";
import { NameSpaceEnum } from "../auth/name-space/mongo/schemas/name-space.schema";
import type { IPersonalityService } from "../interfaces/personality.service.interface";
import type { IClaimReviewService } from "../interfaces/claim-review.service.interface";

@Injectable({ scope: Scope.REQUEST })
export class StatsService {
    constructor(
        @Inject(REQUEST) private req: BaseRequest,
        @Inject("ClaimReviewService")
        private claimReviewService: IClaimReviewService,
        @Inject("PersonalityService")
        private readonly personalityService: IPersonalityService,
        @Inject("ClaimService") private claimService: IClaimService
    ) {}

    getHomeStats() {
        return Promise.all([
            this.claimService.count({
                isHidden: false,
                isDeleted: false,
                nameSpace: this.req.params.namespace || NameSpaceEnum.Main,
            }),
            this.personalityService.count({
                isHidden: false,
                isDeleted: false,
            }),
            this.claimReviewService.count({
                query: {
                    isHidden: false,
                    isDeleted: false,
                    nameSpace: this.req.params.namespace || NameSpaceEnum.Main,
                },
            }),
        ]).then((values) => {
            return {
                claims: values[0],
                personalities: values[1],
                reviews: values[2],
            };
        });
    }
}
