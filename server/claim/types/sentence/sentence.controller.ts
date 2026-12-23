import { Controller, Put, Get, Inject, Req, Res } from "@nestjs/common";
import type { ISentenceService } from "../../../interfaces/sentence.service.interface";
import type { Response } from "express";
import type { BaseRequest } from "../../../types";
import { ClaimReviewService } from "../../../claim-review/claim-review.service";
import { toVisibleContent } from "../../../claim-review/shared/review-visibility";
import { varyBySession } from "../../../common/response-cache";
import { ApiTags } from "@nestjs/swagger";
import { Auth } from "../../../auth/decorators/auth.decorator";
import { ZodBody, ZodParam } from "../../../common/validation";
import { dataHash } from "../../../../lib/schemas";
import { SentenceTopicsSchema } from "../../dto/claim.dto";
import type { SentenceTopicsDto } from "../../dto/claim.dto";

@Controller()
export class SentenceController {
    constructor(
        @Inject("SentenceService") private sentenceService: ISentenceService,
        private claimReviewService: ClaimReviewService
    ) {}

    @ApiTags("claim")
    @Auth({ public: true })
    @Get("api/sentence/:data_hash")
    async getSentenceByHash(
        @ZodParam("data_hash", dataHash) data_hash: string,
        @Req() req: BaseRequest,
        @Res({ passthrough: true }) res: Response
    ) {
        varyBySession(req, res);
        return toVisibleContent(
            await this.sentenceService.getByDataHash(data_hash),
            req,
            () => this.claimReviewService.getReviewByDataHash(data_hash)
        );
    }

    @ApiTags("claim")
    @Put("api/sentence/:data_hash")
    update(
        @ZodParam("data_hash", dataHash) data_hash: string,
        @ZodBody(SentenceTopicsSchema) topics: SentenceTopicsDto
    ) {
        return this.sentenceService.updateSentenceWithTopics(topics, data_hash);
    }
}
